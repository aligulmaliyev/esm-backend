import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Student } from '../student/entities/student.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { User } from '../../users/user.entity';
import { ExamAttemptStatus } from '../../shared/types/enums';

export interface ExamTrendPoint {
  month: string; // "YYYY-MM"
  avg: number;
}

export interface ScoreDistributionBucket {
  range: string;
  count: number;
}

export interface AttendanceTrendPoint {
  week: string;
  rate: number;
}

export interface AtRiskStudent {
  studentId: string;
  name: string;
  avgScore: number;
  attendance: number;
  risk: 'high' | 'medium';
}

export interface TopPerformer {
  studentId: string;
  name: string;
  avgScore: number;
  attendance: number;
  rank: number;
}

export interface ClassAnalyticsData {
  stats: {
    avgScore: number;
    passRate: number;
    attendance: number;
    programCompletion: number;
  };
  examTrend: ExamTrendPoint[];
  scoreDistribution: ScoreDistributionBucket[];
  attendanceTrend: AttendanceTrendPoint[];
  atRisk: AtRiskStudent[];
  topPerformers: TopPerformer[];
}

@Injectable()
export class ClassAnalyticsService {
  constructor(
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

    @InjectRepository(SyllabusSection)
    private syllabusRepo: Repository<SyllabusSection>,
  ) {}

  async getAnalytics(
    classId: string,
    _user?: User,
  ): Promise<{ data: ClassAnalyticsData }> {
    const students = await this.studentRepo.find({ where: { classId } });
    const studentIds = students.map((s) => s.id);

    // Get exam assignments for this class
    const assignments = await this.assignmentRepo.find({ where: { classId } });
    const examIds = assignments.map((a) => a.examId);

    // Get all exams
    const examMap: Record<string, Exam> = {};
    if (examIds.length > 0) {
      const exams = await this.examRepo.findByIds(examIds);
      for (const exam of exams) {
        examMap[exam.id] = exam;
      }
    }

    // Get all attempts for this class's exams and students
    let allAttempts: ExamAttempt[] = [];
    if (examIds.length > 0 && studentIds.length > 0) {
      allAttempts = await this.attemptRepo
        .createQueryBuilder('at')
        .where('at.exam_id IN (:...examIds)', { examIds })
        .andWhere('at.student_id IN (:...studentIds)', { studentIds })
        .andWhere('at.status IN (:...statuses)', {
          statuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.GRADED],
        })
        .getMany();
    }

    // Get all attendance for this class
    const allAttendance = await this.attendanceRepo.find({
      where: { classId },
    });

    // Get syllabus sections
    const allSections = await this.syllabusRepo.find({ where: { classId } });
    const completedSections = allSections.filter(
      (s) => s.status === 'completed',
    );

    // ── Compute global stats ──────────────────────────────────────────────────
    const attemptPercentages = allAttempts
      .map((attempt) => {
        const exam = examMap[attempt.examId];
        if (!exam || exam.totalPoints === 0) return null;
        return ((attempt.score ?? 0) / exam.totalPoints) * 100;
      })
      .filter((percentage): percentage is number => percentage !== null);

    const avgScore =
      attemptPercentages.length > 0
        ? Math.round(
            attemptPercentages.reduce((sum, value) => sum + value, 0) /
              attemptPercentages.length,
          )
        : 0;

    const passRate =
      attemptPercentages.length > 0
        ? Math.round(
            (attemptPercentages.filter((p) => {
              // Find passing score from the attempt's exam
              return p >= 50; // default passing score threshold
            }).length /
              attemptPercentages.length) *
              100,
          )
        : 0;

    // Attendance rate across all students
    const studentAttendanceRates: Record<string, number> = {};
    for (const student of students) {
      const records = allAttendance.filter(
        (record) => record.studentId === student.id,
      );
      const total = records.length;
      const present = records.filter(
        (record) => record.status === 'PRESENT' || record.status === 'LATE',
      ).length;
      studentAttendanceRates[student.id] =
        total > 0 ? Math.round((present / total) * 100) : 0;
    }

    const avgAttendance =
      students.length > 0
        ? Math.round(
            Object.values(studentAttendanceRates).reduce(
              (sum, value) => sum + value,
              0,
            ) / students.length,
          )
        : 0;

    const programCompletion =
      allSections.length > 0
        ? Math.round((completedSections.length / allSections.length) * 100)
        : 0;

    // ── Exam trend (group by month) ───────────────────────────────────────────
    const monthlyScores: Record<string, number[]> = {};
    for (const attempt of allAttempts) {
      const date = attempt.submittedAt ?? attempt.createdAt;
      if (!date) continue;
      const d = new Date(date);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const exam = examMap[attempt.examId];
      if (!exam || exam.totalPoints === 0) continue;
      const pct = ((attempt.score ?? 0) / exam.totalPoints) * 100;
      if (!monthlyScores[monthKey]) monthlyScores[monthKey] = [];
      monthlyScores[monthKey].push(pct);
    }

    const examTrend: ExamTrendPoint[] = Object.entries(monthlyScores)
      .sort(([monthA], [monthB]) => monthA.localeCompare(monthB))
      .map(([month, scores]) => ({
        month,
        avg: Math.round(
          scores.reduce((sum, value) => sum + value, 0) / scores.length,
        ),
      }));

    // ── Score distribution ────────────────────────────────────────────────────
    const studentAvgScores: Record<string, number[]> = {};
    for (const attempt of allAttempts) {
      const exam = examMap[attempt.examId];
      if (!exam || exam.totalPoints === 0) continue;
      const pct = ((attempt.score ?? 0) / exam.totalPoints) * 100;
      if (!studentAvgScores[attempt.studentId])
        studentAvgScores[attempt.studentId] = [];
      studentAvgScores[attempt.studentId].push(pct);
    }

    const buckets: ScoreDistributionBucket[] = [
      { range: '0-20', count: 0 },
      { range: '21-40', count: 0 },
      { range: '41-60', count: 0 },
      { range: '61-80', count: 0 },
      { range: '81-100', count: 0 },
    ];

    for (const scores of Object.values(studentAvgScores)) {
      const avg = scores.reduce((sum, value) => sum + value, 0) / scores.length;
      if (avg <= 20) buckets[0].count++;
      else if (avg <= 40) buckets[1].count++;
      else if (avg <= 60) buckets[2].count++;
      else if (avg <= 80) buckets[3].count++;
      else buckets[4].count++;
    }

    // ── Attendance trend (by week number within month) ────────────────────────
    const weeklyAttendance: Record<string, { present: number; total: number }> =
      {};
    for (const record of allAttendance) {
      const d = new Date(record.date);
      const weekNum = Math.ceil(d.getDate() / 7);
      const weekKey = `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
      if (!weeklyAttendance[weekKey])
        weeklyAttendance[weekKey] = { present: 0, total: 0 };
      weeklyAttendance[weekKey].total++;
      if (record.status === 'PRESENT' || record.status === 'LATE') {
        weeklyAttendance[weekKey].present++;
      }
    }

    const attendanceTrend: AttendanceTrendPoint[] = Object.entries(
      weeklyAttendance,
    )
      .sort(([weekA], [weekB]) => weekA.localeCompare(weekB))
      .slice(-12) // last 12 weeks
      .map(([week, data]) => ({
        week,
        rate:
          data.total > 0 ? Math.round((data.present / data.total) * 100) : 0,
      }));

    // ── At-risk students ──────────────────────────────────────────────────────
    const atRisk: AtRiskStudent[] = [];
    for (const student of students) {
      const scores = studentAvgScores[student.id] ?? [];
      const studentAvgScore =
        scores.length > 0
          ? scores.reduce((sum, value) => sum + value, 0) / scores.length
          : 0;
      const attendanceRate = studentAttendanceRates[student.id] ?? 0;

      const lowScore = studentAvgScore < 50;
      const lowAttendance = attendanceRate < 70;

      if (lowScore || lowAttendance) {
        atRisk.push({
          studentId: student.id,
          name: `${student.firstName} ${student.lastName}`,
          avgScore: Math.round(studentAvgScore),
          attendance: attendanceRate,
          risk: lowScore && lowAttendance ? 'high' : 'medium',
        });
      }
    }

    // ── Top performers ────────────────────────────────────────────────────────
    const topPerformers: TopPerformer[] = students
      .map((student) => {
        const scores = studentAvgScores[student.id] ?? [];
        const studentAvgScore =
          scores.length > 0
            ? scores.reduce((sum, value) => sum + value, 0) / scores.length
            : 0;
        const attendanceRate = studentAttendanceRates[student.id] ?? 0;
        return {
          studentId: student.id,
          name: `${student.firstName} ${student.lastName}`,
          avgScore: Math.round(studentAvgScore),
          attendance: attendanceRate,
          rank: 0, // set after sort
        };
      })
      .sort((a, b) => b.avgScore - a.avgScore)
      .slice(0, 5)
      .map((s, i) => ({ ...s, rank: i + 1 }));

    return {
      data: {
        stats: {
          avgScore,
          passRate,
          attendance: avgAttendance,
          programCompletion,
        },
        examTrend,
        scoreDistribution: buckets,
        attendanceTrend,
        atRisk,
        topPerformers,
      },
    };
  }
}
