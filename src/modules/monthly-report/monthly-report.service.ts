import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MonthlyReport } from './entities/monthly-report.entity';
import { Student } from '../student/entities/student.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { Parent } from '../parent/entities/parent.entity';
import { ClassEntity } from '../class/entities/class.entity';
import {
  GenerateReportsDto,
  UpdateReportDto,
  SendAllDto,
} from './dto/monthly-report.dto';
import { User } from '../../users/user.entity';
import { Role, ExamAttemptStatus } from '../../shared/types/enums';

@Injectable()
export class MonthlyReportService {
  constructor(
    @InjectRepository(MonthlyReport)
    private reportRepo: Repository<MonthlyReport>,

    @InjectRepository(Student)
    private studentRepo: Repository<Student>,

    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,

    @InjectRepository(ExamAttempt)
    private attemptRepo: Repository<ExamAttempt>,

    @InjectRepository(ExamAssignment)
    private assignmentRepo: Repository<ExamAssignment>,

    @InjectRepository(Exam)
    private examRepo: Repository<Exam>,

    @InjectRepository(SyllabusSection)
    private syllabusRepo: Repository<SyllabusSection>,

    @InjectRepository(Parent)
    private parentRepo: Repository<Parent>,

    @InjectRepository(ClassEntity)
    private classRepo: Repository<ClassEntity>,
  ) {}

  async findAll(
    user: User,
    classId?: string,
    month?: number,
    year?: number,
  ): Promise<{ data: MonthlyReport[] }> {
    const qb = this.reportRepo.createQueryBuilder('r');

    if (user.role === Role.PARENT) {
      const parent = await this.parentRepo.findOne({
        where: { userId: user.id },
      });
      const childIds = parent?.childrenIds ?? [];
      if (childIds.length === 0) return { data: [] };
      qb.andWhere('r.student_id IN (:...childIds)', { childIds });
      qb.andWhere('r.status = :status', { status: 'sent' });
    } else if (user.role === Role.TEACHER) {
      qb.andWhere(
        'r.class_id IN (SELECT id::text FROM classes WHERE teacher_id = :tid)',
        {
          tid: user.id,
        },
      );
    } else if (user.role === Role.COURSE) {
      qb.andWhere(
        'r.class_id IN (SELECT id::text FROM classes WHERE organization_id = :orgId)',
        {
          orgId: user.organizationId,
        },
      );
    }

    if (classId) qb.andWhere('r.class_id = :classId', { classId });
    if (month) qb.andWhere('r.month = :month', { month });
    if (year) qb.andWhere('r.year = :year', { year });

    qb.orderBy('r.year', 'DESC').addOrderBy('r.month', 'DESC');

    const data = await qb.getMany();
    return { data };
  }

  async findOne(id: string): Promise<{ data: MonthlyReport }> {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Hesabat tapılmadı');
    return { data: report };
  }

  async generate(
    dto: GenerateReportsDto,
    _user: User,
  ): Promise<{ data: MonthlyReport[]; message: string }> {
    const cls = await this.classRepo.findOne({ where: { id: dto.classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');

    const students = await this.studentRepo.find({
      where: { classId: dto.classId },
    });

    // Get completed syllabus topics for this class
    const completedSections = await this.syllabusRepo.find({
      where: { classId: dto.classId, status: 'completed' },
    });
    const topics = completedSections.flatMap((s) => s.topics);

    // Get exam assignments for this class
    const assignments = await this.assignmentRepo.find({
      where: { classId: dto.classId },
    });
    const examIds = assignments.map((a) => a.examId);

    // Date prefix for the month
    const monthStr = String(dto.month).padStart(2, '0');
    const datePrefix = `${dto.year}-${monthStr}`;

    const reports: MonthlyReport[] = [];

    for (const student of students) {
      // Attendance for this month
      const attendanceRecords = await this.attendanceRepo
        .createQueryBuilder('a')
        .where('a.class_id = :classId', { classId: dto.classId })
        .andWhere('a.student_id = :studentId', { studentId: student.id })
        .andWhere('a.date LIKE :prefix', { prefix: `${datePrefix}%` })
        .getMany();

      const attendanceTotal = attendanceRecords.length;
      const attendancePresent = attendanceRecords.filter(
        (r) => r.status === 'PRESENT' || r.status === 'LATE',
      ).length;
      const attendanceRate =
        attendanceTotal > 0
          ? Math.round((attendancePresent / attendanceTotal) * 100)
          : 0;

      // Exam attempts for this month
      const grades: MonthlyReport['grades'] = [];
      if (examIds.length > 0) {
        const attempts = await this.attemptRepo
          .createQueryBuilder('at')
          .where('at.student_id = :studentId', { studentId: student.id })
          .andWhere('at.exam_id IN (:...examIds)', { examIds })
          .andWhere('at.status IN (:...statuses)', {
            statuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.GRADED],
          })
          .getMany();

        for (const attempt of attempts) {
          // Filter to this month by submittedAt
          const submitted = attempt.submittedAt ?? attempt.createdAt;
          if (!submitted) continue;
          const submittedDate = new Date(submitted);
          const attemptMonth = submittedDate.getMonth() + 1;
          const attemptYear = submittedDate.getFullYear();
          if (attemptMonth !== dto.month || attemptYear !== dto.year) continue;

          const exam = await this.examRepo.findOne({
            where: { id: attempt.examId },
          });
          if (!exam) continue;

          grades.push({
            title: exam.title,
            type: 'exam',
            score: attempt.score ?? 0,
            maxScore: exam.totalPoints > 0 ? exam.totalPoints : 100,
            submitted: true,
          });
        }
      }

      const averageScore =
        grades.length > 0
          ? Math.round(
              grades.reduce(
                (sum, g) =>
                  sum + (g.maxScore > 0 ? (g.score / g.maxScore) * 100 : 0),
                0,
              ) / grades.length,
            )
          : 0;

      // Upsert: check if report already exists
      const existing = await this.reportRepo.findOne({
        where: {
          classId: dto.classId,
          studentId: student.id,
          month: dto.month,
          year: dto.year,
        },
      });

      if (existing) {
        Object.assign(existing, {
          className: cls.name,
          studentName: `${student.firstName} ${student.lastName}`,
          attendanceTotal,
          attendancePresent,
          attendanceRate,
          grades,
          averageScore,
          topics,
        });
        const saved = await this.reportRepo.save(existing);
        reports.push(saved);
      } else {
        const report = this.reportRepo.create({
          classId: dto.classId,
          className: cls.name,
          studentId: student.id,
          studentName: `${student.firstName} ${student.lastName}`,
          month: dto.month,
          year: dto.year,
          attendanceTotal,
          attendancePresent,
          attendanceRate,
          grades,
          averageScore,
          topics,
          teacherComment: '',
          status: 'draft',
          sentAt: null,
        });
        const saved = await this.reportRepo.save(report);
        reports.push(saved);
      }
    }

    return { data: reports, message: `${reports.length} hesabat yaradıldı` };
  }

  async update(
    id: string,
    dto: UpdateReportDto,
  ): Promise<{ data: MonthlyReport; message: string }> {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Hesabat tapılmadı');

    if (dto.teacherComment !== undefined)
      report.teacherComment = dto.teacherComment;
    if (dto.status !== undefined) report.status = dto.status;

    const saved = await this.reportRepo.save(report);
    return { data: saved, message: 'Hesabat yeniləndi' };
  }

  async send(id: string): Promise<{ data: MonthlyReport; message: string }> {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Hesabat tapılmadı');

    report.status = 'sent';
    report.sentAt = new Date();
    const saved = await this.reportRepo.save(report);
    return { data: saved, message: 'Hesabat göndərildi' };
  }

  async sendAll(
    dto: SendAllDto,
  ): Promise<{ data: { sent: number }; message: string }> {
    const reports = await this.reportRepo.find({
      where: {
        classId: dto.classId,
        month: dto.month,
        year: dto.year,
        status: 'draft',
      },
    });

    const now = new Date();
    for (const report of reports) {
      report.status = 'sent';
      report.sentAt = now;
    }
    await this.reportRepo.save(reports);

    return {
      data: { sent: reports.length },
      message: `${reports.length} hesabat göndərildi`,
    };
  }

  async getParentReports(
    user: User,
    studentId?: string,
  ): Promise<{ data: MonthlyReport[] }> {
    const parent = await this.parentRepo.findOne({
      where: { userId: user.id },
    });
    const childIds = parent?.childrenIds ?? [];
    if (childIds.length === 0) return { data: [] };

    const qb = this.reportRepo
      .createQueryBuilder('r')
      .where('r.student_id IN (:...childIds)', { childIds })
      .andWhere('r.status = :status', { status: 'sent' });

    if (studentId) {
      qb.andWhere('r.student_id = :studentId', { studentId });
    }

    qb.orderBy('r.year', 'DESC').addOrderBy('r.month', 'DESC');
    const data = await qb.getMany();
    return { data };
  }
}
