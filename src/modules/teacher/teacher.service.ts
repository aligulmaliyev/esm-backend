import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { ClassEntity } from '../class/entities/class.entity';
import { Student } from '../student/entities/student.entity';
import { User } from '../../users/user.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { Role } from '../../shared/types/enums';
import { PaginationMeta } from '../../shared/types/pagination';
import { TeacherFilterDto } from './dto/teacher-filter.dto';
import { CreateTeacherDto } from './dto/create-teacher.dto';
import { UpdateTeacherDto } from './dto/update-teacher.dto';

type SafeUser = Omit<
  User,
  'passwordHash' | 'resetPasswordCode' | 'resetPasswordExpiry' | 'lastLoginAt'
>;

type EnrichedTeacher = SafeUser & {
  classCount: number;
  studentCount: number;
  classNames: string[];
  avgScore: number;
  attendanceRate: number;
  completionRate: number;
};

@Injectable()
export class TeacherService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(ClassEntity) private classRepo: Repository<ClassEntity>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(ExamAttempt)
    private examAttemptRepo: Repository<ExamAttempt>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(ExamAssignment)
    private examAssignmentRepo: Repository<ExamAssignment>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(HomeworkAssignment)
    private hwAssignmentRepo: Repository<HomeworkAssignment>,
    @InjectRepository(SyllabusSection)
    private syllabusRepo: Repository<SyllabusSection>,
  ) {}

  async findAll(
    user: User,
    filter: TeacherFilterDto,
  ): Promise<{ data: EnrichedTeacher[]; meta: PaginationMeta }> {
    const empty = {
      data: [] as EnrichedTeacher[],
      meta: {
        total: 0,
        page: 1,
        perPage: 20,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
    };

    if (user.role !== Role.COURSE && user.role !== Role.SUPER_ADMIN)
      return empty;

    const qb = this.userRepo
      .createQueryBuilder('u')
      .where('u.role = :role', { role: Role.TEACHER });

    if (user.role === Role.COURSE) {
      qb.andWhere('u.organization_id = :orgId', { orgId: user.organizationId });
    } else if (filter.organizationId) {
      qb.andWhere('u.organization_id = :orgId', {
        orgId: filter.organizationId,
      });
    }

    if (filter.search) {
      qb.andWhere(
        '(u.first_name ILIKE :search OR u.last_name ILIKE :search OR u.email ILIKE :search)',
        { search: `%${filter.search}%` },
      );
    }

    if (filter.status === 'active') {
      qb.andWhere('u.is_active = true');
    } else if (filter.status === 'inactive') {
      qb.andWhere('u.is_active = false');
    }

    if (filter.subject) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM subjects s
          WHERE s.id = :subjectId
          AND (
            s.name = ANY(u.subjects)
            OR EXISTS (SELECT 1 FROM classes c WHERE c.teacher_id = u.id::text AND c.subject = s.name)
          )
        )`,
        { subjectId: filter.subject },
      );
    }

    const page = filter.page ?? 1;
    const perPage = filter.limit ?? filter.perPage ?? 20;
    const total = await qb.getCount();
    const totalPages = Math.ceil(total / perPage);

    qb.orderBy('u.first_name', 'ASC');
    qb.skip((page - 1) * perPage).take(perPage);
    const rawData = await qb.getMany();

    const data: EnrichedTeacher[] = await Promise.all(
      rawData.map(async (u) => {
        const {
          passwordHash: _passwordHash,
          resetPasswordCode: _resetPasswordCode,
          resetPasswordExpiry: _resetPasswordExpiry,
          lastLoginAt: _lastLoginAt,
          ...safe
        } = u;

        const classCount = await this.classRepo.count({
          where: { teacherId: u.id },
        });
        const studentCount = await this.studentRepo.count({
          where: { teacherId: u.id },
        });
        const classes = await this.classRepo.find({
          where: { teacherId: u.id },
          select: ['name'],
        });

        return {
          ...safe,
          classCount,
          studentCount,
          classNames: classes.map((c) => c.name),
          avgScore: 0,
          attendanceRate: 0,
          completionRate: 0,
        };
      }),
    );

    return {
      data,
      meta: {
        total,
        page,
        perPage,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(id: string): Promise<{ data: SafeUser }> {
    const u = await this.userRepo.findOne({
      where: { id, role: Role.TEACHER },
    });
    if (!u) throw new NotFoundException('Müəllim tapılmadı');

    const {
      passwordHash: _passwordHash,
      resetPasswordCode: _resetPasswordCode,
      resetPasswordExpiry: _resetPasswordExpiry,
      lastLoginAt: _lastLoginAt,
      ...rest
    } = u;
    return { data: rest as SafeUser };
  }

  async getStats(
    teacherId: string,
    currentUser: User,
  ): Promise<{ data: Record<string, unknown> }> {
    const teacher = await this.userRepo.findOne({
      where: { id: teacherId, role: Role.TEACHER },
    });
    if (!teacher) throw new NotFoundException('Müəllim tapılmadı');

    if (
      currentUser.role === Role.COURSE &&
      teacher.organizationId !== currentUser.organizationId
    ) {
      throw new ForbiddenException('Bu müəllimə icazəniz yoxdur');
    }

    const AZ_MONTHS: Record<string, string> = {
      '01': 'Yan', '02': 'Fev', '03': 'Mar', '04': 'Apr',
      '05': 'May', '06': 'İyn', '07': 'İyl', '08': 'Avq',
      '09': 'Sen', '10': 'Okt', '11': 'Noy', '12': 'Dek',
    };

    const classes = await this.classRepo.find({ where: { teacherId } });
    const studentCount = await this.studentRepo.count({ where: { teacherId } });

    // All student IDs across teacher's classes
    const allStudents = await this.studentRepo.find({ where: { teacherId } });
    const allStudentIds = allStudents.map((s) => s.id);

    // All exam IDs for this teacher
    const teacherExams = await this.examRepo.find({ where: { teacherId } });
    const teacherExamIds = teacherExams.map((e) => e.id);

    // All completed attempts for teacher's students on teacher's exams
    let allAttempts: ExamAttempt[] = [];
    if (allStudentIds.length > 0 && teacherExamIds.length > 0) {
      allAttempts = await this.examAttemptRepo
        .createQueryBuilder('a')
        .where('a.student_id IN (:...sids)', { sids: allStudentIds })
        .andWhere('a.exam_id IN (:...eids)', { eids: teacherExamIds })
        .andWhere("a.status IN ('SUBMITTED', 'GRADED')")
        .getMany();
    }

    // ── Per-class stats ───────────────────────────────────────────────────────
    const perClass = await Promise.all(
      classes.map(async (cls) => {
        const students = await this.studentRepo.find({ where: { classId: cls.id } });
        const classStudentIds = students.map((s) => s.id);

        // Avg score & pass rate
        let classAvg = 0;
        let classPassRate = 0;
        if (classStudentIds.length > 0) {
          const clsAttempts = allAttempts.filter((a) =>
            classStudentIds.includes(a.studentId),
          );
          const pcts = clsAttempts
            .filter((a) => a.percentage !== null)
            .map((a) => a.percentage as number);
          if (pcts.length > 0) {
            classAvg = Math.round(pcts.reduce((s, p) => s + p, 0) / pcts.length);
            classPassRate = Math.round(
              (pcts.filter((p) => p >= 50).length / pcts.length) * 100,
            );
          }
        }

        // Attendance
        const attRecords = await this.attendanceRepo
          .find({ where: { classId: cls.id } })
          .catch(() => [] as AttendanceRecord[]);
        const attPresent = attRecords.filter(
          (r) => r.status === 'PRESENT' || r.status === 'LATE',
        ).length;
        const classAttendance =
          attRecords.length > 0
            ? Math.round((attPresent / attRecords.length) * 100)
            : 0;

        // Syllabus completion
        const sections = await this.syllabusRepo
          .find({ where: { classId: cls.id } })
          .catch(() => [] as SyllabusSection[]);
        const completedSections = sections.filter(
          (s) => s.status === 'completed',
        ).length;
        const classCompletion =
          sections.length > 0
            ? Math.round((completedSections / sections.length) * 100)
            : 0;

        // Exam count
        const examCount = await this.examAssignmentRepo
          .count({ where: { classId: cls.id } })
          .catch(() => 0);

        // Homework count
        const homeworkCount = await this.hwAssignmentRepo
          .createQueryBuilder('a')
          .where(':classId = ANY(a.class_ids)', { classId: cls.id })
          .getCount()
          .catch(() => 0);

        return {
          classId: cls.id,
          className: cls.name,
          studentCount: students.length,
          avgScore: classAvg,
          passRate: classPassRate,
          attendanceRate: classAttendance,
          completionRate: classCompletion,
          examCount,
          homeworkCount,
        };
      }),
    );

    // ── Overall averages ──────────────────────────────────────────────────────
    const avgScore =
      perClass.length > 0
        ? Math.round(perClass.reduce((s, c) => s + c.avgScore, 0) / perClass.length)
        : 0;
    const attendanceRate =
      perClass.length > 0
        ? Math.round(
            perClass.reduce((s, c) => s + c.attendanceRate, 0) / perClass.length,
          )
        : 0;
    const completionRate =
      perClass.length > 0
        ? Math.round(
            perClass.reduce((s, c) => s + c.completionRate, 0) / perClass.length,
          )
        : 0;

    // ── Score by month ────────────────────────────────────────────────────────
    const monthMap = new Map<string, number[]>();
    for (const a of allAttempts) {
      if (!a.submittedAt || a.percentage === null) continue;
      const month = new Date(a.submittedAt).toISOString().slice(0, 7);
      if (!monthMap.has(month)) monthMap.set(month, []);
      monthMap.get(month)!.push(a.percentage);
    }
    const scoreByMonth = [...monthMap.entries()].sort().map(([month, scores]) => ({
      month: AZ_MONTHS[month.slice(5)] ?? month,
      avgScore: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
    }));

    // ── Recent exams ──────────────────────────────────────────────────────────
    const recentExams: Array<{
      examTitle: string;
      className: string;
      date: string;
      participatedCount: number;
      totalStudents: number;
      avgScore: number;
      passRate: number;
    }> = [];

    if (classes.length > 0) {
      const classIds = classes.map((c) => c.id);
      const recentAssignments = await this.examAssignmentRepo
        .createQueryBuilder('ea')
        .where('ea.class_id IN (:...cids)', { cids: classIds })
        .andWhere("ea.target_type = 'class'")
        .orderBy('ea.end_date', 'DESC')
        .limit(5)
        .getMany()
        .catch(() => [] as ExamAssignment[]);

      for (const assignment of recentAssignments) {
        const exam = await this.examRepo.findOne({ where: { id: assignment.examId } });
        if (!exam) continue;
        const cls = classes.find((c) => c.id === assignment.classId);
        const clsStudents = await this.studentRepo.find({
          where: { classId: assignment.classId ?? undefined },
        });
        const clsStudentIds = clsStudents.map((s) => s.id);

        const examAttempts =
          clsStudentIds.length > 0
            ? await this.examAttemptRepo
                .createQueryBuilder('a')
                .where('a.exam_id = :eid', { eid: exam.id })
                .andWhere('a.student_id IN (:...sids)', { sids: clsStudentIds })
                .andWhere("a.status IN ('SUBMITTED', 'GRADED')")
                .getMany()
                .catch(() => [] as ExamAttempt[])
            : [];

        const pcts = examAttempts
          .filter((a) => a.percentage !== null)
          .map((a) => a.percentage as number);
        const examAvg =
          pcts.length > 0
            ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length)
            : 0;
        const examPassRate =
          pcts.length > 0
            ? Math.round((pcts.filter((p) => p >= 50).length / pcts.length) * 100)
            : 0;

        recentExams.push({
          examTitle: exam.title,
          className: cls?.name ?? '',
          date: assignment.endDate?.toISOString().slice(0, 10) ?? '',
          participatedCount: examAttempts.length,
          totalStudents: clsStudents.length,
          avgScore: examAvg,
          passRate: examPassRate,
        });
      }
    }

    return {
      data: {
        classCount: classes.length,
        studentCount,
        avgScore,
        attendanceRate,
        completionRate,
        classNames: classes.map((c) => c.name),
        perClass,
        scoreByMonth,
        recentExams,
      },
    };
  }

  async create(
    dto: CreateTeacherDto,
    currentUser: User,
  ): Promise<{ data: SafeUser; message: string }> {
    const existing = await this.userRepo.findOne({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException('Bu email artıq istifadə olunur');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const teacher = this.userRepo.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
      role: Role.TEACHER,
      isActive: true,
      isIndependent: false,
      organizationId: currentUser.organizationId,
      subjects: dto.subjects ?? [],
    });
    const saved = await this.userRepo.save(teacher);

    const {
      passwordHash: _ph,
      resetPasswordCode: _rc,
      resetPasswordExpiry: _re,
      lastLoginAt: _lla,
      ...safe
    } = saved;
    return { data: safe as SafeUser, message: 'Müəllim yaradıldı' };
  }

  async update(
    id: string,
    dto: UpdateTeacherDto,
    currentUser: User,
  ): Promise<{ data: SafeUser; message: string }> {
    const teacher = await this.userRepo.findOne({
      where: { id, role: Role.TEACHER },
    });
    if (!teacher) throw new NotFoundException('Müəllim tapılmadı');

    if (
      currentUser.role === Role.COURSE &&
      teacher.organizationId !== currentUser.organizationId
    ) {
      throw new ForbiddenException('Bu müəllimə icazəniz yoxdur');
    }

    Object.assign(teacher, {
      ...(dto.firstName !== undefined && { firstName: dto.firstName }),
      ...(dto.lastName !== undefined && { lastName: dto.lastName }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.subjects !== undefined && { subjects: dto.subjects }),
    });

    const saved = await this.userRepo.save(teacher);

    const {
      passwordHash: _ph,
      resetPasswordCode: _rc,
      resetPasswordExpiry: _re,
      lastLoginAt: _lla,
      ...safe
    } = saved;
    return { data: safe as SafeUser, message: 'Müəllim yeniləndi' };
  }

  async remove(
    id: string,
    currentUser: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const teacher = await this.userRepo.findOne({
      where: { id, role: Role.TEACHER },
    });
    if (!teacher) throw new NotFoundException('Müəllim tapılmadı');

    if (
      currentUser.role === Role.COURSE &&
      teacher.organizationId !== currentUser.organizationId
    ) {
      throw new ForbiddenException('Bu müəllimə icazəniz yoxdur');
    }

    teacher.isActive = false;
    await this.userRepo.save(teacher);
    return { data: { deleted: true }, message: 'Müəllim deaktiv edildi' };
  }
}
