import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../users/user.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Exam } from '../exam/entities/exam.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { Role, ExamStatus } from '../../shared/types/enums';

const AZ_DAYS = ['B.', 'B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.'];

const AZ_MONTHS: Record<string, string> = {
  '01': 'Yan', '02': 'Fev', '03': 'Mar', '04': 'Apr',
  '05': 'May', '06': 'İyn', '07': 'İyl', '08': 'Avq',
  '09': 'Sen', '10': 'Okt', '11': 'Noy', '12': 'Dek',
};

@Injectable()
export class CourseStatsService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
    @InjectRepository(ClassEntity) private classRepo: Repository<ClassEntity>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(ExamAttempt) private attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
  ) {}

  async getCourseStats(orgId: string) {
    const [
      teacherCount,
      studentCount,
      parentCount,
      classCount,
      activeExams,
      completedExams,
    ] = await Promise.all([
      this.userRepo.count({
        where: { organizationId: orgId, role: Role.TEACHER },
      }),
      this.studentRepo.count({ where: { organizationId: orgId } }),
      this.parentRepo.count({ where: { organizationId: orgId } }),
      this.classRepo.count({ where: { organizationId: orgId } }),
      this.examRepo.count({
        where: { organizationId: orgId, status: ExamStatus.PUBLISHED },
      }),
      this.examRepo.count({
        where: { organizationId: orgId, status: ExamStatus.ARCHIVED },
      }),
    ]);

    // Avg score from attempts on org exams (cast uuid→varchar for join)
    const avgResult = await this.attemptRepo
      .createQueryBuilder('attempt')
      .innerJoin(
        Exam,
        'exam',
        'exam.id::text = attempt.exam_id AND exam.organization_id = :orgId',
        { orgId },
      )
      .select('AVG(attempt.percentage)', 'avg')
      .where('attempt.percentage IS NOT NULL')
      .getRawOne<{ avg: string | null }>();
    const avgScore = Math.round(parseFloat(avgResult?.avg ?? '0') || 0);

    // Avg attendance for org students
    const orgStudentIds = (
      await this.studentRepo.find({
        where: { organizationId: orgId },
        select: ['id'],
      })
    ).map((student) => student.id);

    let attendanceRate = 0;
    if (orgStudentIds.length > 0) {
      const records = await this.attendanceRepo
        .createQueryBuilder('attendance')
        .where('attendance.student_id = ANY(:ids)', { ids: orgStudentIds })
        .getMany();
      if (records.length > 0) {
        const present = records.filter(
          (record) =>
            record.status === 'PRESENT' || record.status === 'EXCUSED',
        ).length;
        attendanceRate = Math.round((present / records.length) * 100);
      }
    }

    const [dailyScoreTrend, classComparison] = await Promise.all([
      this.getDailyScoreTrendByOrg(orgId, 7),
      this.getClassComparisonByOrg(orgId),
    ]);

    return {
      data: {
        teacherCount,
        studentCount,
        parentCount,
        classCount,
        activeExams,
        completedExams,
        avgScore,
        attendanceRate,
        dailyScoreTrend,
        classComparison,
      },
    };
  }

  private async getDailyScoreTrendByOrg(orgId: string | undefined, days = 7): Promise<Array<{ day: string; score: number | null }>> {
    const since = new Date();
    since.setDate(since.getDate() - days + 1);
    since.setHours(0, 0, 0, 0);

    const qb = this.attemptRepo
      .createQueryBuilder('attempt')
      .innerJoin(Exam, 'exam', 'exam.id::text = attempt.exam_id')
      .select("TO_CHAR(attempt.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')", 'day')
      .addSelect('AVG(attempt.percentage)', 'avgScore')
      .where('attempt.created_at >= :since', { since })
      .andWhere('attempt.percentage IS NOT NULL');

    if (orgId) qb.andWhere('exam.organization_id = :orgId', { orgId });

    qb.groupBy("TO_CHAR(attempt.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')").orderBy('day', 'ASC');

    const rows = await qb.getRawMany<{ day: string; avgScore: string }>();
    const dataMap = new Map(rows.map((r) => [r.day, Math.round(parseFloat(r.avgScore) || 0)]));

    const result: Array<{ day: string; score: number | null }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      result.push({ day: AZ_DAYS[d.getDay()], score: dataMap.has(dateStr) ? (dataMap.get(dateStr) ?? null) : null });
    }
    return result;
  }

  private async getClassComparisonByOrg(orgId: string | undefined): Promise<Array<{ name: string; score: number }>> {
    const classQb = this.classRepo.createQueryBuilder('cls');
    if (orgId) classQb.where('cls.organization_id = :orgId', { orgId });
    const classes = await classQb.getMany();

    const data = await Promise.all(
      classes.map(async (cls) => {
        const avgResult = await this.attemptRepo
          .createQueryBuilder('attempt')
          .innerJoin(Student, 'student', 'student.id::text = attempt.student_id::text')
          .select('AVG(attempt.percentage)', 'avg')
          .where('student.class_id::text = :classId', { classId: cls.id })
          .andWhere('attempt.percentage IS NOT NULL')
          .getRawOne<{ avg: string | null }>();
        return { name: cls.name, score: Math.round(parseFloat(avgResult?.avg ?? '0') || 0) };
      }),
    );

    return data.filter((d) => d.score > 0).sort((a, b) => b.score - a.score).slice(0, 8);
  }

  async getRecentActivity(user: User, limit = 10): Promise<{ data: Array<{ id: string; text: string; createdAt: string; score: number | null }> }> {
    const orgId = user.organizationId ?? undefined;
    if (!orgId) return { data: [] };

    type ActivityItem = { id: string; text: string; createdAt: Date; score: number | null };
    const activities: ActivityItem[] = [];

    // Recent exam attempts
    const attempts = await this.attemptRepo
      .createQueryBuilder('attempt')
      .innerJoin(Exam, 'exam', 'exam.id::text = attempt.exam_id')
      .innerJoin(Student, 'student', 'student.id::text = attempt.student_id::text')
      .select('attempt.id', 'id')
      .addSelect('exam.title', 'examTitle')
      .addSelect('student.firstName', 'firstName')
      .addSelect('student.lastName', 'lastName')
      .addSelect('attempt.percentage', 'percentage')
      .addSelect('attempt.created_at', 'createdAt')
      .where('exam.organization_id = :orgId', { orgId })
      .andWhere('attempt.percentage IS NOT NULL')
      .orderBy('attempt.created_at', 'DESC')
      .limit(5)
      .getRawMany<{ id: string; examTitle: string; firstName: string; lastName: string; percentage: string; createdAt: Date }>();

    for (const a of attempts) {
      activities.push({
        id: `attempt-${a.id}`,
        text: `${a.firstName} ${a.lastName} "${a.examTitle}" imtahanını tamamladı`,
        createdAt: a.createdAt,
        score: Math.round(parseFloat(a.percentage) || 0),
      });
    }

    // Recent student registrations
    const students = await this.studentRepo
      .createQueryBuilder('student')
      .where('student.organization_id = :orgId', { orgId })
      .orderBy('student.created_at', 'DESC')
      .limit(4)
      .getMany();

    for (const s of students) {
      activities.push({
        id: `student-${s.id}`,
        text: `Yeni tələbə ${s.firstName} ${s.lastName} qeydiyyatdan keçdi`,
        createdAt: s.createdAt,
        score: null,
      });
    }

    // Recent published exams
    const exams = await this.examRepo
      .createQueryBuilder('exam')
      .where('exam.organization_id = :orgId', { orgId })
      .andWhere('exam.status = :status', { status: ExamStatus.PUBLISHED })
      .orderBy('exam.created_at', 'DESC')
      .limit(3)
      .getMany();

    for (const e of exams) {
      activities.push({
        id: `exam-${e.id}`,
        text: `"${e.title}" imtahanı yayımlandı`,
        createdAt: e.createdAt,
        score: null,
      });
    }

    activities.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      data: activities.slice(0, limit).map((a) => ({
        id: a.id,
        text: a.text,
        createdAt: new Date(a.createdAt).toISOString(),
        score: a.score,
      })),
    };
  }

  // ── Reports ──────────────────────────────────────────────────────────────────

  async getReportSummary(
    user: User,
    startDate?: string,
    endDate?: string,
  ) {
    const orgId = user.organizationId ?? undefined;
    const teacherId = user.role === Role.TEACHER ? user.id : undefined;

    // Date window
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;

    // Student count
    const studentQb = this.studentRepo.createQueryBuilder('s');
    if (orgId) studentQb.where('s.organization_id = :orgId', { orgId });
    else if (teacherId) studentQb.where('s.teacher_id = :teacherId', { teacherId });
    const totalStudents = await studentQb.getCount();

    // New students this month
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const newQb = this.studentRepo.createQueryBuilder('s')
      .where('s.created_at >= :monthStart', { monthStart });
    if (orgId) newQb.andWhere('s.organization_id = :orgId', { orgId });
    else if (teacherId) newQb.andWhere('s.teacher_id = :teacherId', { teacherId });
    const newStudentsThisMonth = await newQb.getCount();

    // Attempt base query (scope by org or teacher via exam join)
    const buildAttemptQb = () => {
      const qb = this.attemptRepo.createQueryBuilder('attempt')
        .innerJoin(
          Exam, 'exam',
          'exam.id::text = attempt.exam_id',
        )
        .where('attempt.percentage IS NOT NULL');
      if (orgId) qb.andWhere('exam.organization_id = :orgId', { orgId });
      else if (teacherId) qb.andWhere('exam.teacher_id = :teacherId', { teacherId });
      if (start) qb.andWhere('attempt.created_at >= :start', { start });
      if (end) qb.andWhere('attempt.created_at <= :end', { end });
      return qb;
    };

    const completedAttempts = await buildAttemptQb().getCount();

    const avgResult = await buildAttemptQb()
      .select('AVG(attempt.percentage)', 'avg')
      .getRawOne<{ avg: string | null }>();
    const avgScore = Math.round(parseFloat(avgResult?.avg ?? '0') || 0);

    const passedCount = await buildAttemptQb()
      .andWhere('attempt.percentage >= exam.passing_score')
      .getCount();
    const passRate = completedAttempts > 0
      ? Math.round((passedCount / completedAttempts) * 100)
      : 0;

    return {
      data: {
        totalStudents,
        newStudentsThisMonth,
        completedAttempts,
        avgScore,
        passRate,
      },
    };
  }

  async getMonthlyStats(user: User, months: number) {
    const orgId = user.organizationId ?? undefined;
    const teacherId = user.role === Role.TEACHER ? user.id : undefined;

    const since = new Date();
    since.setMonth(since.getMonth() - months);

    const qb = this.attemptRepo.createQueryBuilder('attempt')
      .innerJoin(Exam, 'exam', 'exam.id::text = attempt.exam_id')
      .select("TO_CHAR(attempt.created_at, 'YYYY-MM')", 'month')
      .addSelect('COUNT(*)', 'attempts')
      .addSelect('AVG(attempt.percentage)', 'avgScore')
      .where('attempt.created_at >= :since', { since })
      .andWhere('attempt.percentage IS NOT NULL');

    if (orgId) qb.andWhere('exam.organization_id = :orgId', { orgId });
    else if (teacherId) qb.andWhere('exam.teacher_id = :teacherId', { teacherId });

    qb.groupBy("TO_CHAR(attempt.created_at, 'YYYY-MM')")
      .orderBy('month', 'ASC');

    const rows = await qb.getRawMany<{ month: string; attempts: string; avgScore: string }>();

    const data = rows.map((r) => ({
      month: AZ_MONTHS[r.month.slice(5)] ?? r.month,
      exams: Number(r.attempts),
      avgScore: Math.round(parseFloat(r.avgScore) || 0),
    }));

    return { data };
  }

  async getClassPerformance(user: User) {
    const orgId = user.organizationId ?? undefined;
    const teacherId = user.role === Role.TEACHER ? user.id : undefined;

    const classQb = this.classRepo.createQueryBuilder('cls');
    if (orgId) classQb.where('cls.organization_id = :orgId', { orgId });
    else if (teacherId) classQb.where('cls.teacher_id = :teacherId', { teacherId });
    const classes = await classQb.getMany();

    const data = await Promise.all(
      classes.map(async (cls) => {
        const studentCount = await this.studentRepo.count({ where: { classId: cls.id } });

        const avgResult = await this.attemptRepo.createQueryBuilder('attempt')
          .innerJoin(Student, 'student', 'student.id::text = attempt.student_id::text')
          .select('AVG(attempt.percentage)', 'avg')
          .addSelect('COUNT(*)', 'cnt')
          .where('student.class_id::text = :classId', { classId: cls.id })
          .andWhere('attempt.percentage IS NOT NULL')
          .getRawOne<{ avg: string | null; cnt: string }>();

        const attResult = await this.attendanceRepo.createQueryBuilder('att')
          .select('COUNT(*)', 'total')
          .addSelect("SUM(CASE WHEN att.status IN ('PRESENT','EXCUSED') THEN 1 ELSE 0 END)", 'present')
          .where('att.class_id = :classId', { classId: cls.id })
          .getRawOne<{ total: string; present: string }>();

        const total = Number(attResult?.total ?? 0);
        const present = Number(attResult?.present ?? 0);

        return {
          id: cls.id,
          name: cls.name,
          studentCount,
          avgScore: Math.round(parseFloat(avgResult?.avg ?? '0') || 0),
          examCount: Number(avgResult?.cnt ?? 0),
          attendanceRate: total > 0 ? Math.round((present / total) * 100) : 0,
        };
      }),
    );

    return { data: data.sort((a, b) => b.avgScore - a.avgScore) };
  }

  async getTeacherPerformance(user: User) {
    const orgId = user.organizationId ?? undefined;
    if (!orgId) return { data: [] };

    const teachers = await this.userRepo.find({
      where: { organizationId: orgId, role: Role.TEACHER },
    });

    const data = await Promise.all(
      teachers.map(async (teacher) => {
        const studentCount = await this.studentRepo.count({ where: { teacherId: teacher.id } });
        const classCount = await this.classRepo.count({ where: { teacherId: teacher.id } });

        const avgResult = await this.attemptRepo.createQueryBuilder('attempt')
          .innerJoin(Exam, 'exam', 'exam.id::text = attempt.exam_id')
          .select('AVG(attempt.percentage)', 'avg')
          .where('exam.teacher_id = :teacherId', { teacherId: teacher.id })
          .andWhere('attempt.percentage IS NOT NULL')
          .getRawOne<{ avg: string | null }>();

        const classes = await this.classRepo.find({
          where: { teacherId: teacher.id },
          select: ['id'],
        });
        const classIds = classes.map((c) => c.id);

        let attendanceRate = 0;
        if (classIds.length > 0) {
          const attResult = await this.attendanceRepo.createQueryBuilder('att')
            .select('COUNT(*)', 'total')
            .addSelect("SUM(CASE WHEN att.status IN ('PRESENT','EXCUSED') THEN 1 ELSE 0 END)", 'present')
            .where('att.class_id = ANY(:ids)', { ids: classIds })
            .getRawOne<{ total: string; present: string }>();
          const total = Number(attResult?.total ?? 0);
          const present = Number(attResult?.present ?? 0);
          attendanceRate = total > 0 ? Math.round((present / total) * 100) : 0;
        }

        return {
          id: teacher.id,
          name: `${teacher.firstName} ${teacher.lastName}`,
          studentCount,
          classCount,
          avgScore: Math.round(parseFloat(avgResult?.avg ?? '0') || 0),
          attendanceRate,
        };
      }),
    );

    return { data: data.sort((a, b) => b.avgScore - a.avgScore) };
  }
}
