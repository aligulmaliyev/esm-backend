import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GradebookConfig } from './entities/gradebook-config.entity';
import { Student } from '../student/entities/student.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { UpdateWeightsDto, OverrideScoreDto } from './dto/gradebook.dto';
import { User } from '../../users/user.entity';
import { ExamAttemptStatus } from '../../shared/types/enums';

export interface AssessmentColumn {
  id: string;
  title: string;
  type: 'exam';
  maxScore: number;
}

export interface StudentRow {
  studentId: string;
  studentName: string;
  assessments: Array<{
    assessmentId: string;
    score: number | null;
    percentage: number | null;
    submitted: boolean;
  }>;
  attendanceRate: number;
  weightedAvg: number;
}

export interface GradebookData {
  config: GradebookConfig;
  assessments: AssessmentColumn[];
  students: StudentRow[];
}

@Injectable()
export class GradebookService {
  constructor(
    @InjectRepository(GradebookConfig)
    private configRepo: Repository<GradebookConfig>,

    @InjectRepository(Student)
    private studentRepo: Repository<Student>,

    @InjectRepository(ExamAssignment)
    private assignmentRepo: Repository<ExamAssignment>,

    @InjectRepository(ExamAttempt)
    private attemptRepo: Repository<ExamAttempt>,

    @InjectRepository(Exam)
    private examRepo: Repository<Exam>,

    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
  ) {}

  private async getOrCreateConfig(classId: string): Promise<GradebookConfig> {
    let config = await this.configRepo.findOne({ where: { classId } });
    if (!config) {
      config = await this.configRepo.save(
        this.configRepo.create({
          classId,
          weights: { exam: 40, homework: 40, attendance: 20 },
          manualOverrides: {},
        }),
      );
    }
    return config;
  }

  async getGradebook(
    classId: string,
    _user: User,
  ): Promise<{ data: GradebookData }> {
    const config = await this.getOrCreateConfig(classId);
    const students = await this.studentRepo.find({ where: { classId } });

    // Get exam assignments for this class
    const assignments = await this.assignmentRepo.find({ where: { classId } });
    const examIds = assignments.map((a) => a.examId);

    // Build assessment columns from exams
    const assessments: AssessmentColumn[] = [];
    const examMap: Record<string, Exam> = {};
    if (examIds.length > 0) {
      const exams = await this.examRepo.findByIds(examIds);
      for (const exam of exams) {
        examMap[exam.id] = exam;
        assessments.push({
          id: exam.id,
          title: exam.title,
          type: 'exam',
          maxScore: exam.totalPoints > 0 ? exam.totalPoints : 100,
        });
      }
    }

    // Build student rows
    const studentRows: StudentRow[] = [];
    for (const student of students) {
      // Get attempts for each exam
      const studentAssessments: StudentRow['assessments'] = [];
      let totalWeightedScore = 0;
      let totalMaxScore = 0;

      for (const assessment of assessments) {
        const overrideKey = `${student.id}:${assessment.id}`;
        const override = config.manualOverrides[overrideKey];

        if (override !== undefined) {
          // Manual override exists
          const percentage =
            assessment.maxScore > 0
              ? (override ?? 0 / assessment.maxScore) * 100
              : null;
          studentAssessments.push({
            assessmentId: assessment.id,
            score: override,
            percentage,
            submitted: true,
          });
          if (override !== null && assessment.maxScore > 0) {
            totalWeightedScore += override;
            totalMaxScore += assessment.maxScore;
          }
        } else {
          // Look for best attempt
          const attempts = await this.attemptRepo.find({
            where: {
              examId: assessment.id,
              studentId: student.id,
            },
          });
          const completed = attempts.filter(
            (a) =>
              a.status === ExamAttemptStatus.SUBMITTED ||
              a.status === ExamAttemptStatus.GRADED,
          );

          if (completed.length === 0) {
            studentAssessments.push({
              assessmentId: assessment.id,
              score: null,
              percentage: null,
              submitted: false,
            });
          } else {
            // Best score
            const best = completed.reduce((prev, curr) =>
              (curr.score ?? 0) > (prev.score ?? 0) ? curr : prev,
            );
            const score = best.score ?? 0;
            const maxScore = assessment.maxScore;
            const percentage =
              maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
            studentAssessments.push({
              assessmentId: assessment.id,
              score,
              percentage,
              submitted: true,
            });
            totalWeightedScore += score;
            totalMaxScore += maxScore;
          }
        }
      }

      // Attendance rate
      const attendanceRecords = await this.attendanceRepo.find({
        where: { classId, studentId: student.id },
      });
      const total = attendanceRecords.length;
      const present = attendanceRecords.filter(
        (r) => r.status === 'PRESENT' || r.status === 'LATE',
      ).length;
      const attendanceRate =
        total > 0 ? Math.round((present / total) * 100) : 0;

      // Weighted average
      const examScore =
        totalMaxScore > 0 ? (totalWeightedScore / totalMaxScore) * 100 : 0;
      const weightedAvg = Math.round(
        examScore * (config.weights.exam / 100) +
          examScore * (config.weights.homework / 100) + // homework approximated from exam for now
          attendanceRate * (config.weights.attendance / 100),
      );

      studentRows.push({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        assessments: studentAssessments,
        attendanceRate,
        weightedAvg: Math.min(100, weightedAvg),
      });
    }

    return {
      data: { config, assessments, students: studentRows },
    };
  }

  async updateWeights(
    classId: string,
    dto: UpdateWeightsDto,
  ): Promise<{ data: GradebookConfig; message: string }> {
    const config = await this.getOrCreateConfig(classId);
    config.weights = {
      exam: dto.exam,
      homework: dto.homework,
      attendance: dto.attendance,
    };
    const saved = await this.configRepo.save(config);
    return { data: saved, message: 'Çəkilər yeniləndi' };
  }

  async overrideScore(
    classId: string,
    dto: OverrideScoreDto,
  ): Promise<{ data: GradebookConfig; message: string }> {
    const config = await this.getOrCreateConfig(classId);
    const key = `${dto.studentId}:${dto.assessmentId}`;

    if (dto.score === null) {
      delete config.manualOverrides[key];
    } else {
      config.manualOverrides[key] = dto.score;
    }

    // TypeORM needs to detect the jsonb change
    config.manualOverrides = { ...config.manualOverrides };
    const saved = await this.configRepo.save(config);
    return { data: saved, message: 'Xal yeniləndi' };
  }
}
