import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { User } from '../../users/user.entity';
import { Organization } from '../../organizations/organization.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Exam } from '../exam/entities/exam.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { AuditLog } from './entities/audit-log.entity';
import { Role, AppModule } from '../../shared/types/enums';
import {
  CreateCourseDto,
  UpdateCourseDto,
  StatusDto,
  CreateIndependentTeacherDto,
  UpdateIndependentTeacherDto,
  AdminUserFilterDto,
  AdminListFilterDto,
} from './dto/admin.dto';

const DEFAULT_MODULES: AppModule[] = [
  AppModule.QUESTION_BANK,
  AppModule.EXAMS,
  AppModule.MATERIALS,
  AppModule.HOMEWORK,
  AppModule.RESULTS,
  AppModule.REPORTS,
  AppModule.TIMETABLE,
  AppModule.MEETINGS,
  AppModule.MESSAGES,
  AppModule.ATTENDANCE,
];

function paginate<T>(items: T[], page: number, limit: number) {
  const total = items.length;
  const start = (page - 1) * limit;
  const data = items.slice(start, start + limit);
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
}

// The admin's chosen password, or a random one returned once; either way the user must change it
function initialPassword(chosen?: string): {
  password: string;
  temporaryPassword?: string;
} {
  if (chosen) return { password: chosen };
  const temporaryPassword = randomBytes(9).toString('base64url');
  return { password: temporaryPassword, temporaryPassword };
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Organization) private orgRepo: Repository<Organization>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
    @InjectRepository(ClassEntity) private classRepo: Repository<ClassEntity>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(ExamAttempt) private attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(AuditLog) private auditRepo: Repository<AuditLog>,
  ) {}

  // ── Stats ────────────────────────────────────────────────────────────────────

  async getStats() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalCourses,
      activeCourses,
      totalTeachers,
      totalStudents,
      totalParents,
      totalExams,
      examsThisMonth,
      avgResult,
    ] = await Promise.all([
      this.orgRepo.count(),
      this.orgRepo.count({ where: { isActive: true } }),
      this.userRepo.count({ where: { role: Role.TEACHER } }),
      this.studentRepo.count(),
      this.parentRepo.count(),
      this.examRepo.count(),
      this.examRepo
        .createQueryBuilder('exam')
        .where('exam.created_at >= :start', { start: monthStart })
        .getCount(),
      this.attemptRepo
        .createQueryBuilder('attempt')
        .select('AVG(attempt.percentage)', 'avg')
        .where('attempt.percentage IS NOT NULL')
        .getRawOne<{ avg: string | null }>(),
    ]);

    const avgScore = Math.round(parseFloat(avgResult?.avg ?? '0') || 0);

    return {
      data: {
        totalCourses,
        activeCourses,
        totalTeachers,
        totalStudents,
        totalParents,
        totalExams,
        examsThisMonth,
        avgScore,
      },
    };
  }

  // ── Courses ──────────────────────────────────────────────────────────────────

  async getCourses(filter: AdminListFilterDto) {
    const page = Number(filter.page ?? 1);
    const limit = Number(filter.limit ?? 20);
    const search = filter.search ?? '';

    const orgs = await this.orgRepo.find({
      order: { createdAt: 'DESC' },
    });

    const filtered = search
      ? orgs.filter((org) =>
          org.name.toLowerCase().includes(search.toLowerCase()),
        )
      : orgs;

    // Enrich with counts
    const data = await Promise.all(
      filtered.map(async (org) => {
        const [teacherCount, studentCount] = await Promise.all([
          this.userRepo.count({
            where: { organizationId: org.id, role: Role.TEACHER },
          }),
          this.studentRepo.count({ where: { organizationId: org.id } }),
        ]);
        return {
          id: org.id,
          name: org.name,
          email: org.email ?? null,
          phone: org.phone ?? null,
          city: org.address ?? null,
          teacherCount,
          studentCount,
          isActive: org.isActive,
          plan: 'free',
          createdAt: org.createdAt,
        };
      }),
    );

    return paginate(data, page, limit);
  }

  async createCourse(dto: CreateCourseDto) {
    const existingUser = await this.userRepo.findOne({
      where: { email: dto.adminEmail },
    });
    if (existingUser)
      throw new ConflictException('Bu email artıq istifadə olunur');

    const org = await this.orgRepo.save(
      this.orgRepo.create({
        name: dto.name,
        address: dto.city ?? undefined,
        isActive: true,
        enabledModules: DEFAULT_MODULES,
        teacherRestrictions: [],
      }),
    );

    const { password, temporaryPassword } = initialPassword(dto.password);
    const user = await this.userRepo.save(
      this.userRepo.create({
        email: dto.adminEmail,
        firstName: dto.adminFirstName,
        lastName: dto.adminLastName,
        phone: dto.adminPhone,
        passwordHash: await bcrypt.hash(password, 10),
        mustChangePassword: true,
        role: Role.COURSE,
        isActive: true,
        isIndependent: false,
        organizationId: org.id,
      }),
    );

    return {
      data: {
        course: org,
        user: { ...user, passwordHash: undefined },
        temporaryPassword,
      },
    };
  }

  async getCourseModules(courseId: string) {
    const org = await this.orgRepo.findOne({ where: { id: courseId } });
    if (!org) throw new NotFoundException('Kurs tapılmadı');
    return { data: { enabledModules: org.enabledModules ?? DEFAULT_MODULES } };
  }

  async getTeacherModules(teacherId: string) {
    const teacher = await this.userRepo.findOne({
      where: { id: teacherId, role: Role.TEACHER, isIndependent: true },
    });
    if (!teacher) throw new NotFoundException('Müstəqil müəllim tapılmadı');
    return {
      data: { enabledModules: teacher.enabledModules ?? DEFAULT_MODULES },
    };
  }

  async updateCourseModules(courseId: string, enabledModules: AppModule[]) {
    const org = await this.orgRepo.findOne({ where: { id: courseId } });
    if (!org) throw new NotFoundException('Kurs tapılmadı');

    org.enabledModules = enabledModules;
    await this.orgRepo.save(org);

    return { data: { enabledModules: org.enabledModules } };
  }

  async updateTeacherModules(teacherId: string, enabledModules: AppModule[]) {
    const teacher = await this.userRepo.findOne({
      where: { id: teacherId, role: Role.TEACHER, isIndependent: true },
    });
    if (!teacher) throw new NotFoundException('Müstəqil müəllim tapılmadı');

    teacher.enabledModules = enabledModules;
    await this.userRepo.save(teacher);

    return { data: { enabledModules } };
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Kurs tapılmadı');

    if (dto.name) org.name = dto.name;
    if (dto.city !== undefined) org.address = dto.city;
    if (dto.phone !== undefined) org.phone = dto.phone;
    if (dto.email !== undefined) org.email = dto.email;

    await this.orgRepo.save(org);
    return { data: org };
  }

  async setCourseStatus(id: string, dto: StatusDto) {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Kurs tapılmadı');

    org.isActive = dto.isActive;
    await this.orgRepo.save(org);

    // Sync all org users with the new status
    await this.userRepo.update(
      { organizationId: id },
      { isActive: dto.isActive },
    );

    return { data: org };
  }

  // ── Users ────────────────────────────────────────────────────────────────────

  async getUsers(filter: AdminUserFilterDto) {
    const page = Number(filter.page ?? 1);
    const limit = Number(filter.limit ?? 20);
    const search = filter.search ?? '';

    const qb = this.userRepo.createQueryBuilder('user');

    if (filter.role) {
      qb.where('user.role = :role', { role: filter.role });
    }

    if (search) {
      const clause = filter.role ? 'andWhere' : 'where';
      qb[clause](
        '(user.first_name ILIKE :s OR user.last_name ILIKE :s OR user.email ILIKE :s)',
        { s: `%${search}%` },
      );
    }

    qb.orderBy('user.created_at', 'DESC');
    const allUsers = await qb.getMany();

    // Enrich with org info
    const orgIds = [
      ...new Set(allUsers.map((user) => user.organizationId).filter(Boolean)),
    ] as string[];
    const orgs =
      orgIds.length > 0
        ? await this.orgRepo.find({ where: { id: In(orgIds) } })
        : [];
    const orgMap = new Map(orgs.map((org) => [org.id, org]));

    const enriched = allUsers.map((user) => ({
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone ?? null,
      isActive: user.isActive,
      isIndependent: user.isIndependent,
      courseId: user.organizationId ?? null,
      courseName: user.organizationId
        ? (orgMap.get(user.organizationId)?.name ?? null)
        : null,
      lastLogin: user.lastLoginAt,
      createdAt: user.createdAt,
    }));

    return paginate(enriched, page, limit);
  }

  async setUserStatus(id: string, dto: StatusDto) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('İstifadəçi tapılmadı');
    user.isActive = dto.isActive;
    await this.userRepo.save(user);
    return { data: { id: user.id, isActive: user.isActive } };
  }

  // ── Audit Log ────────────────────────────────────────────────────────────────

  async getAuditLog(filter: AdminListFilterDto) {
    const page = Number(filter.page ?? 1);
    const limit = Number(filter.limit ?? 20);
    const search = filter.search ?? '';

    const qb = this.auditRepo
      .createQueryBuilder('auditLog')
      .orderBy('auditLog.created_at', 'DESC');
    if (search) {
      qb.where(
        '(auditLog.user_name ILIKE :s OR auditLog.action ILIKE :s OR auditLog.resource ILIKE :s OR auditLog.details ILIKE :s)',
        { s: `%${search}%` },
      );
    }

    const all = await qb.getMany();
    return paginate(all, page, limit);
  }

  // ── Analytics ────────────────────────────────────────────────────────────────

  async getAnalytics() {
    const AZ_MONTHS: Record<string, string> = {
      '01': 'Yan',
      '02': 'Fev',
      '03': 'Mar',
      '04': 'Apr',
      '05': 'May',
      '06': 'İyn',
      '07': 'İyl',
      '08': 'Avq',
      '09': 'Sen',
      '10': 'Okt',
      '11': 'Noy',
      '12': 'Dek',
    };

    // examsByMonth: last 6 months
    const examsByMonthRaw = await this.examRepo
      .createQueryBuilder('e')
      .select("TO_CHAR(e.created_at, 'YYYY-MM')", 'month')
      .addSelect('COUNT(*)', 'count')
      .where("e.created_at >= NOW() - INTERVAL '6 months'")
      .groupBy("TO_CHAR(e.created_at, 'YYYY-MM')")
      .orderBy('month', 'ASC')
      .getRawMany<{ month: string; count: string }>();
    const examsByMonth = examsByMonthRaw.map((row) => ({
      month: row.month,
      count: Number(row.count),
    }));

    // scoreDistribution: bucket attempts by percentage ranges
    const ranges = [
      { label: '0-20', min: 0, max: 20 },
      { label: '21-40', min: 21, max: 40 },
      { label: '41-60', min: 41, max: 60 },
      { label: '61-80', min: 61, max: 80 },
      { label: '81-100', min: 81, max: 100 },
    ];
    const scoreDistribution = await Promise.all(
      ranges.map(async (range) => {
        const count = await this.attemptRepo
          .createQueryBuilder('attempt')
          .where('attempt.percentage >= :min AND attempt.percentage <= :max', {
            min: range.min,
            max: range.max,
          })
          .getCount();
        return { range: range.label, count };
      }),
    );

    // userGrowth: last 6 months — teachers and students registered
    const userGrowthRaw = await this.userRepo
      .createQueryBuilder('u')
      .select("TO_CHAR(u.created_at, 'YYYY-MM')", 'month')
      .addSelect(
        "SUM(CASE WHEN u.role = 'TEACHER' THEN 1 ELSE 0 END)",
        'teachers',
      )
      .addSelect(
        "SUM(CASE WHEN u.role = 'STUDENT' THEN 1 ELSE 0 END)",
        'students',
      )
      .where("u.created_at >= NOW() - INTERVAL '6 months'")
      .groupBy("TO_CHAR(u.created_at, 'YYYY-MM')")
      .orderBy('month', 'ASC')
      .getRawMany<{ month: string; teachers: string; students: string }>();
    const userGrowth = userGrowthRaw.map((row) => ({
      month: row.month,
      teachers: Number(row.teachers),
      students: Number(row.students),
    }));

    // registrationTrend: last 14 days — students + teachers per day
    const regSince = new Date();
    regSince.setDate(regSince.getDate() - 13);
    regSince.setHours(0, 0, 0, 0);
    const regRaw = await this.userRepo
      .createQueryBuilder('u')
      .select("TO_CHAR(u.created_at, 'DD.MM')", 'day')
      .addSelect(
        "SUM(CASE WHEN u.role = 'STUDENT' THEN 1 ELSE 0 END)",
        'students',
      )
      .addSelect(
        "SUM(CASE WHEN u.role = 'TEACHER' THEN 1 ELSE 0 END)",
        'teachers',
      )
      .where('u.created_at >= :regSince', { regSince })
      .groupBy("TO_CHAR(u.created_at, 'DD.MM')")
      .getRawMany<{ day: string; students: string; teachers: string }>();
    const registrationTrend: {
      day: string;
      students: number;
      teachers: number;
    }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayStr = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      const found = regRaw.find((r) => r.day === dayStr);
      registrationTrend.push({
        day: dayStr,
        students: Number(found?.students ?? 0),
        teachers: Number(found?.teachers ?? 0),
      });
    }

    // examActivity: last 6 months — created vs taken (attempts)
    const examActSince = new Date();
    examActSince.setMonth(examActSince.getMonth() - 6);
    const [examCreatedRaw, examTakenRaw] = await Promise.all([
      this.examRepo
        .createQueryBuilder('exam')
        .select("TO_CHAR(exam.created_at, 'YYYY-MM')", 'month')
        .addSelect('COUNT(*)', 'count')
        .where('exam.created_at >= :since', { since: examActSince })
        .groupBy("TO_CHAR(exam.created_at, 'YYYY-MM')")
        .orderBy('month', 'ASC')
        .getRawMany<{ month: string; count: string }>(),
      this.attemptRepo
        .createQueryBuilder('attempt')
        .select("TO_CHAR(attempt.created_at, 'YYYY-MM')", 'month')
        .addSelect('COUNT(*)', 'count')
        .where('attempt.created_at >= :since', { since: examActSince })
        .groupBy("TO_CHAR(attempt.created_at, 'YYYY-MM')")
        .orderBy('month', 'ASC')
        .getRawMany<{ month: string; count: string }>(),
    ]);
    const examActivityMap = new Map<
      string,
      { month: string; created: number; taken: number }
    >();
    for (const row of examCreatedRaw) {
      const label = AZ_MONTHS[row.month.slice(5)] ?? row.month;
      examActivityMap.set(row.month, {
        month: label,
        created: Number(row.count),
        taken: 0,
      });
    }
    for (const row of examTakenRaw) {
      const label = AZ_MONTHS[row.month.slice(5)] ?? row.month;
      const entry = examActivityMap.get(row.month) ?? {
        month: label,
        created: 0,
        taken: 0,
      };
      entry.taken = Number(row.count);
      examActivityMap.set(row.month, entry);
    }
    const examActivity = [...examActivityMap.values()];

    // dailyActiveUsers: last 14 days from lastLoginAt
    const dauSince = new Date();
    dauSince.setDate(dauSince.getDate() - 13);
    dauSince.setHours(0, 0, 0, 0);
    const dauRaw = await this.userRepo
      .createQueryBuilder('u')
      .select("TO_CHAR(u.last_login_at, 'DD.MM')", 'day')
      .addSelect('COUNT(DISTINCT u.id)', 'users')
      .where('u.last_login_at >= :dauSince', { dauSince })
      .groupBy("TO_CHAR(u.last_login_at, 'DD.MM')")
      .getRawMany<{ day: string; users: string }>();
    const dailyActiveUsers: { day: string; users: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayStr = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      const found = dauRaw.find((r) => r.day === dayStr);
      dailyActiveUsers.push({ day: dayStr, users: Number(found?.users ?? 0) });
    }

    // topCourses: orgs by student count — enriched with admin email + teacher count
    const orgs = await this.orgRepo.find({ where: { isActive: true } });
    const topCoursesRaw = await Promise.all(
      orgs.map(async (org) => {
        const [admin, students, teachers] = await Promise.all([
          this.userRepo.findOne({
            where: { organizationId: org.id, role: Role.COURSE },
          }),
          this.studentRepo.count({ where: { organizationId: org.id } }),
          this.userRepo.count({
            where: { organizationId: org.id, role: Role.TEACHER },
          }),
        ]);
        return {
          id: org.id,
          name: org.name,
          admin: admin?.email ?? '—',
          students,
          teachers,
        };
      }),
    );
    const topCourses = topCoursesRaw
      .sort((a, b) => b.students - a.students)
      .slice(0, 5);

    return {
      data: {
        examsByMonth,
        scoreDistribution,
        userGrowth,
        registrationTrend,
        examActivity,
        dailyActiveUsers,
        topCourses,
      },
    };
  }

  // ── Independent Teachers ─────────────────────────────────────────────────────

  async getIndependentTeachers(filter: AdminListFilterDto) {
    const page = Number(filter.page ?? 1);
    const limit = Number(filter.limit ?? 20);
    const search = filter.search ?? '';

    const qb = this.userRepo
      .createQueryBuilder('user')
      .where('user.role = :role', { role: Role.TEACHER })
      .andWhere('user.is_independent = true')
      .orderBy('user.created_at', 'DESC');

    if (search) {
      qb.andWhere(
        '(user.first_name ILIKE :s OR user.last_name ILIKE :s OR user.email ILIKE :s)',
        { s: `%${search}%` },
      );
    }

    const teachers = await qb.getMany();

    const enriched = await Promise.all(
      teachers.map(async (teacher) => {
        const [studentCount, classCount, examCount] = await Promise.all([
          this.studentRepo.count({ where: { teacherId: teacher.id } }),
          this.classRepo.count({ where: { teacherId: teacher.id } }),
          this.examRepo.count({ where: { teacherId: teacher.id } }),
        ]);

        // Get distinct subjects from classes
        const classes = await this.classRepo.find({
          where: { teacherId: teacher.id },
        });
        const subjects = [...new Set(classes.map((cls) => cls.subject))];

        return {
          id: teacher.id,
          email: teacher.email,
          role: teacher.role,
          firstName: teacher.firstName,
          lastName: teacher.lastName,
          phone: teacher.phone ?? null,
          isIndependent: true,
          isActive: teacher.isActive,
          subjects,
          studentCount,
          classCount,
          examCount,
          lastLogin: teacher.lastLoginAt,
          createdAt: teacher.createdAt,
        };
      }),
    );

    return paginate(enriched, page, limit);
  }

  async createIndependentTeacher(dto: CreateIndependentTeacherDto) {
    const existing = await this.userRepo.findOne({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException('Bu email artıq istifadə olunur');

    const { password, temporaryPassword } = initialPassword(dto.password);
    const user = await this.userRepo.save(
      this.userRepo.create({
        email: dto.email,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        passwordHash: await bcrypt.hash(password, 10),
        mustChangePassword: true,
        role: Role.TEACHER,
        isActive: true,
        isIndependent: true,
        organizationId: undefined,
        subjects: dto.subjects ?? [],
      }),
    );

    return { data: { ...user, passwordHash: undefined, temporaryPassword } };
  }

  async updateIndependentTeacher(id: string, dto: UpdateIndependentTeacherDto) {
    const user = await this.userRepo.findOne({
      where: { id, role: Role.TEACHER, isIndependent: true },
    });
    if (!user) throw new NotFoundException('Müstəqil müəllim tapılmadı');

    if (dto.firstName !== undefined) user.firstName = dto.firstName;
    if (dto.lastName !== undefined) user.lastName = dto.lastName;
    if (dto.phone !== undefined) user.phone = dto.phone;
    if (dto.isActive !== undefined) user.isActive = dto.isActive;
    if (dto.subjects !== undefined) user.subjects = dto.subjects;

    await this.userRepo.save(user);
    return { data: { ...user, passwordHash: undefined } };
  }

  async setIndependentTeacherStatus(id: string, dto: StatusDto) {
    const user = await this.userRepo.findOne({
      where: { id, role: Role.TEACHER, isIndependent: true },
    });
    if (!user) throw new NotFoundException('Müstəqil müəllim tapılmadı');
    user.isActive = dto.isActive;
    await this.userRepo.save(user);
    return { data: { id: user.id, isActive: user.isActive } };
  }

  async resetDatabase(adminUserId: string) {
    const em = this.userRepo.manager;

    // Step 1: Keep only the calling admin — do this BEFORE disabling FK checks
    // so we know the exact user to preserve.
    // Null out org link first (org table will be cleared below).
    await em.query(`UPDATE "users" SET organization_id = NULL WHERE id = $1`, [
      adminUserId,
    ]);
    await em.query(`DELETE FROM "users" WHERE id != $1`, [adminUserId]);
    await em.query(`DELETE FROM "refresh_tokens"`);

    // Step 2: Truncate all other tables with FK checks disabled.
    // Do NOT use CASCADE — we handle user/org separately.
    await em.query('SET session_replication_role = replica');

    const tables = [
      'permission_requests',
      'attendance_records',
      'session_notes',
      'exam_attempts',
      'exam_retries',
      'exam_questions',
      'exam_assignments',
      'exams',
      'homework_submissions',
      'homework_templates',
      'homework',
      'questions',
      'question_banks',
      'lesson_cancellations',
      'lesson_reschedules',
      'make_up_options',
      'timetable_entries',
      'timetable_templates',
      'syllabus_sections',
      'student_class_history',
      'classes',
      'materials',
      'material_collections',
      'material_categories',
      'meeting_slots',
      'messages',
      'conversations',
      'notifications',
      'monthly_reports',
      'gradebook_configs',
      'audit_logs',
      'parents',
      'students',
      'subjects',
      'organizations',
    ];

    for (const table of tables) {
      await em
        .query(`TRUNCATE TABLE "${table}"`)
        .catch(() => console.log(`Skip: ${table}`));
    }

    await em.query('SET session_replication_role = DEFAULT');

    return {
      data: {
        message: 'Database sıfırlandı. Yalnız Super Admin qaldı.',
        adminId: adminUserId,
      },
    };
  }
}
