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
import { Parent } from '../parent/entities/parent.entity';
import { User } from '../../users/user.entity';
import { Student } from './entities/student.entity';
import { StudentClassHistory } from './entities/student-class-history.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { StudentFilterDto } from './dto/student-filter.dto';
import { Role } from '../../shared/types/enums';
import { PaginationMeta } from '../../shared/types/pagination';

type EnrichedStudent = Student & {
  parentName: string | null;
  classHistoryCount: number;
  avgScore: null;
  attendanceRate: null;
  homeworkRate: null;
  riskLevel: null;
  completionRate: null;
};

@Injectable()
export class StudentService {
  constructor(
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(ClassEntity) private classRepo: Repository<ClassEntity>,
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
    @InjectRepository(StudentClassHistory)
    private classHistoryRepo: Repository<StudentClassHistory>,
    @InjectRepository(ExamAttempt)
    private examAttemptRepo: Repository<ExamAttempt>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(Homework) private hwRepo: Repository<Homework>,
    @InjectRepository(HomeworkAssignment)
    private hwAssignmentRepo: Repository<HomeworkAssignment>,
    @InjectRepository(HomeworkSubmission)
    private hwSubRepo: Repository<HomeworkSubmission>,
    @InjectRepository(SyllabusSection)
    private syllabusRepo: Repository<SyllabusSection>,
  ) {}

  async findAll(
    user: User,
    filter: StudentFilterDto,
  ): Promise<{ data: EnrichedStudent[]; meta: PaginationMeta }> {
    const qb = this.studentRepo.createQueryBuilder('student');

    switch (user.role) {
      case Role.SUPER_ADMIN:
        break;
      case Role.COURSE:
        qb.andWhere('student.organization_id = :orgId', {
          orgId: user.organizationId,
        });
        break;
      case Role.TEACHER:
        qb.andWhere('student.teacher_id = :teacherId', { teacherId: user.id });
        break;
      case Role.PARENT:
        qb.andWhere('student.parent_id = :parentId', { parentId: user.id });
        break;
      case Role.STUDENT:
        qb.andWhere('student.user_id = :userId', { userId: user.id });
        break;
    }

    if (filter.classId) {
      qb.andWhere('student.class_id = :classId', { classId: filter.classId });
    }

    if (filter.teacherId && user.role !== Role.TEACHER) {
      qb.andWhere('student.teacher_id = :filteredTeacherId', {
        filteredTeacherId: filter.teacherId,
      });
    }

    if (filter.search) {
      qb.andWhere(
        '(student.first_name ILIKE :search OR student.last_name ILIKE :search OR student.email ILIKE :search OR student.student_number ILIKE :search)',
        { search: `%${filter.search}%` },
      );
    }

    if (filter.noParent === true) {
      qb.andWhere('student.parent_id IS NULL');
    }

    if (filter.noClass === true) {
      qb.andWhere('student.class_id IS NULL');
    }

    if (filter.riskOnly === true) {
      qb.andWhere('student.class_id IS NULL');
    }

    const sortOrder =
      filter.sortOrder?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    qb.orderBy('student.first_name', sortOrder);

    const page = filter.page ?? 1;
    const perPage = filter.limit ?? filter.perPage ?? 20;
    const total = await qb.getCount();
    const totalPages = Math.ceil(total / perPage);

    qb.skip((page - 1) * perPage).take(perPage);
    const data = await qb.getMany();

    const enriched: EnrichedStudent[] = await Promise.all(
      data.map(async (student) => {
        let parentName: string | null = null;
        if (student.parentId) {
          const parent = await this.parentRepo.findOne({
            where: { userId: student.parentId },
            select: ['firstName', 'lastName'],
          });
          if (parent) parentName = `${parent.firstName} ${parent.lastName}`;
        }
        let classHistoryCount = 0;
        try {
          classHistoryCount = await this.classHistoryRepo.count({
            where: { studentId: student.userId },
          });
        } catch {
          classHistoryCount = 0;
        }
        return {
          ...student,
          parentName,
          classHistoryCount,
          avgScore: null,
          attendanceRate: null,
          homeworkRate: null,
          riskLevel: null,
          completionRate: null,
        };
      }),
    );

    return {
      data: enriched,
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

  async findOne(id: string, user: User): Promise<{ data: Student }> {
    const student = await this.studentRepo.findOne({ where: { id } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');
    this.checkAccess(student, user);
    return { data: student };
  }

  async getDetailStats(
    studentId: string,
    user: User,
  ): Promise<{ data: Record<string, unknown> }> {
    const student = await this.studentRepo.findOne({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');
    this.checkAccess(student, user);

    const AZ_MONTHS: Record<string, string> = {
      '01': 'Yan', '02': 'Fev', '03': 'Mar', '04': 'Apr',
      '05': 'May', '06': 'İyn', '07': 'İyl', '08': 'Avq',
      '09': 'Sen', '10': 'Okt', '11': 'Noy', '12': 'Dek',
    };

    // ── Exam History ──────────────────────────────────────────────────────────
    const attempts = await this.examAttemptRepo
      .createQueryBuilder('a')
      .where('a.student_id = :sid', { sid: student.id })
      .andWhere("a.status IN ('SUBMITTED', 'GRADED')")
      .orderBy('a.submitted_at', 'DESC')
      .getMany();

    // Build exam map to avoid N+1 queries
    const uniqueExamIds = [...new Set(attempts.map((a) => a.examId))];
    const exams =
      uniqueExamIds.length > 0
        ? await this.examRepo
            .createQueryBuilder('e')
            .where('e.id IN (:...ids)', { ids: uniqueExamIds })
            .getMany()
        : [];
    const examMap = new Map(exams.map((e) => [e.id, e]));

    const examHistory = attempts.map((attempt) => {
      const exam = examMap.get(attempt.examId);
      const pct = attempt.percentage ?? 0;
      const submittedDate = attempt.submittedAt ? new Date(attempt.submittedAt) : null;
      const dateFormatted = submittedDate
        ? `${String(submittedDate.getDate()).padStart(2, '0')}.${String(submittedDate.getMonth() + 1).padStart(2, '0')}.${submittedDate.getFullYear()}`
        : '';
      return {
        examTitle: exam?.title ?? 'N/A',
        className: student.className ?? '',
        date: dateFormatted,
        score: attempt.score ?? 0,
        totalPoints: exam?.totalPoints ?? 0,
        percentage: Math.round(pct),
        passed: pct >= (exam?.passingScore ?? 50),
        duration:
          attempt.submittedAt && attempt.startedAt
            ? Math.round(
                (new Date(attempt.submittedAt).getTime() -
                  new Date(attempt.startedAt).getTime()) /
                  60000,
              )
            : 0,
        // Keep ISO date for month aggregation (not exposed to client)
        _submittedAt: attempt.submittedAt?.toISOString() ?? null,
      };
    });

    const percentages = examHistory.map((e) => e.percentage);
    const avgScore =
      percentages.length > 0
        ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length)
        : 0;
    const passRate =
      percentages.length > 0
        ? Math.round(
            (percentages.filter((p) => p >= 50).length / percentages.length) * 100,
          )
        : 0;

    const monthMap = new Map<string, number[]>();
    for (const e of examHistory) {
      if (!e._submittedAt) continue;
      const month = e._submittedAt.slice(0, 7);
      if (!monthMap.has(month)) monthMap.set(month, []);
      monthMap.get(month)!.push(e.percentage);
    }
    const scoreByMonth = [...monthMap.entries()].sort().map(([month, scores]) => ({
      month: AZ_MONTHS[month.slice(5)] ?? month,
      avgScore: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      passed: scores.filter((s) => s >= 50).length,
      failed: scores.filter((s) => s < 50).length,
    }));

    // Strip internal field before returning
    const examHistoryClean = examHistory.map(({ _submittedAt: _s, ...rest }) => rest);

    // ── Attendance ────────────────────────────────────────────────────────────
    const attendanceRecords = await this.attendanceRepo.find({
      where: { studentId: student.id },
      order: { date: 'DESC' },
    });

    const totalDays = attendanceRecords.length;
    const presentDays = attendanceRecords.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE',
    ).length;
    const absentDays = attendanceRecords.filter((r) => r.status === 'ABSENT').length;
    const lateDays = attendanceRecords.filter((r) => r.status === 'LATE').length;
    const excusedDays = attendanceRecords.filter((r) => r.status === 'EXCUSED').length;
    const attendanceRate =
      totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 0;

    const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const last30 = attendanceRecords.filter((r) => r.date >= cutoff);
    const attendanceLast30 =
      last30.length > 0
        ? Math.round(
            (last30.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length /
              last30.length) *
              100,
          )
        : 0;

    const attendanceDays = attendanceRecords.map((r) => ({
      date: r.date,
      status: r.status,
      note: r.note ?? null,
    }));

    // ── Homework ──────────────────────────────────────────────────────────────
    const hwSubmissions = await this.hwSubRepo.find({
      where: { studentId: student.id },
      order: { submittedAt: 'DESC' },
    });

    const classAssignments = student.classId
      ? await this.hwAssignmentRepo
          .createQueryBuilder('a')
          .where(':classId = ANY(a.class_ids)', { classId: student.classId })
          .getMany()
          .catch(() => [])
      : [];
    const classHomeworkIds = classAssignments.map((a) => a.homeworkId);
    const classHomework: Homework[] =
      classHomeworkIds.length > 0
        ? await this.hwRepo
            .createQueryBuilder('hw')
            .where('hw.id IN (:...ids)', { ids: classHomeworkIds })
            .getMany()
        : [];

    const hwTotal = classHomework.length;
    const hwSubmitted = hwSubmissions.length;
    const hwGraded = hwSubmissions.filter((s) => s.score !== null).length;
    const hwScores = hwSubmissions
      .filter((s) => s.score !== null)
      .map((s) => s.score as number);
    const hwAvgScore =
      hwScores.length > 0
        ? Math.round(hwScores.reduce((a, b) => a + b, 0) / hwScores.length)
        : 0;
    const hwMaxScore = hwScores.length > 0 ? Math.max(...hwScores) : 0;
    const hwLateCount = hwSubmissions.filter((s) => s.isLate).length;

    const hwMap = new Map(classHomework.map((hw) => [hw.id, hw]));
    const assignmentDueDateMap = new Map(
      classAssignments.map((a) => [a.homeworkId, a.dueDate]),
    );
    const homeworkItems = hwSubmissions.map((sub) => {
      const hw = hwMap.get(sub.homeworkId);
      void hw; // hw used for title via sub.homeworkTitle; kept for map presence check
      const dueDate = assignmentDueDateMap.get(sub.homeworkId);
      const dueDateFormatted = dueDate
        ? (() => {
            const d = new Date(dueDate);
            return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
          })()
        : '';
      return {
        title: sub.homeworkTitle,
        dueDate: dueDateFormatted,
        status: sub.status,
        score: sub.score ?? null,
        maxScore: sub.maxScore,
        isLate: sub.isLate,
      };
    });

    // ── Syllabus Completion ───────────────────────────────────────────────────
    const completionByModule: Array<{
      moduleName: string;
      completionRate: number;
    }> = [];
    if (student.classId) {
      const sections = await this.syllabusRepo
        .find({ where: { classId: student.classId } })
        .catch(() => [] as SyllabusSection[]);
      if (sections.length > 0) {
        const completed = sections.filter((s) => s.status === 'completed').length;
        completionByModule.push({
          moduleName: 'Kurs proqramı',
          completionRate: Math.round((completed / sections.length) * 100),
        });
      }
    }

    const completionRate =
      completionByModule.length > 0 ? completionByModule[0].completionRate : 0;

    return {
      data: {
        avgScore,
        passRate,
        attendanceRate,
        attendanceLast30,
        completionRate,
        totalExams: examHistoryClean.length,
        examHistory: examHistoryClean,
        scoreByMonth,
        attendanceDays,
        attendanceSummary: {
          total: totalDays,
          present: presentDays,
          absent: absentDays,
          late: lateDays,
          excused: excusedDays,
        },
        homework: {
          total: hwTotal,
          submitted: hwSubmitted,
          graded: hwGraded,
          avgScore: hwAvgScore,
          maxScore: hwMaxScore,
          lateCount: hwLateCount,
        },
        homeworkItems,
        completionByModule,
      },
    };
  }

  async create(
    dto: CreateStudentDto,
    currentUser: User,
  ): Promise<{ data: Student; message: string }> {
    const existing = await this.userRepo.findOne({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException('Bu email artıq istifadə olunur');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const newUser = this.userRepo.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
      role: Role.STUDENT,
      isActive: true,
      isIndependent: false,
      organizationId: currentUser.organizationId,
    });
    const savedUser = await this.userRepo.save(newUser);

    let className: string | null = null;
    let classTeacherName: string | null = null;
    if (dto.classId) {
      const cls = await this.classRepo.findOne({ where: { id: dto.classId } });
      if (cls) {
        className = cls.name;
        classTeacherName = cls.teacherName ?? null;
      }
    }

    const studentNumber = await this.generateStudentNumber();
    const student = this.studentRepo.create({
      userId: savedUser.id,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone ?? null,
      classId: dto.classId ?? null,
      className,
      teacherId: currentUser.role === Role.TEACHER ? currentUser.id : null,
      organizationId: currentUser.organizationId ?? null,
      studentNumber,
      isActive: true,
    });
    const saved = await this.studentRepo.save(student);

    // Record initial class assignment in history
    if (dto.classId && className) {
      await this.classHistoryRepo.save({
        studentId: savedUser.id,
        classId: dto.classId,
        className,
        teacherName: classTeacherName,
        startDate: new Date(),
        endDate: null,
        reason: 'İlk təyin',
      });
    }

    // Bind parent if provided
    if (dto.parentId) {
      const parent = await this.parentRepo.findOne({ where: { id: dto.parentId } });
      if (parent) {
        await this.studentRepo.update(saved.id, { parentId: parent.userId });
        if (!parent.childrenIds.includes(saved.id)) {
          await this.parentRepo.update(parent.id, {
            childrenIds: [...parent.childrenIds, saved.id],
          });
        }
      }
    }

    return { data: saved, message: 'Tələbə yaradıldı' };
  }

  async update(
    id: string,
    dto: UpdateStudentDto,
    user: User,
  ): Promise<{ data: Student; message: string }> {
    const student = await this.studentRepo.findOne({ where: { id } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');
    this.checkAccess(student, user);

    // Handle parent (re)linking
    if (dto.parentId !== undefined) {
      if (dto.parentId === null) {
        // Unlink from current parent
        if (student.parentId) {
          const oldParent = await this.parentRepo.findOne({ where: { userId: student.parentId } });
          if (oldParent) {
            await this.parentRepo.update(oldParent.id, {
              childrenIds: oldParent.childrenIds.filter((id) => id !== student.id),
            });
          }
        }
        student.parentId = null;
      } else {
        // Link to new parent (dto.parentId is the Parent entity ID)
        const newParent = await this.parentRepo.findOne({ where: { id: dto.parentId } });
        if (newParent) {
          // Unlink from old parent first
          if (student.parentId && student.parentId !== newParent.userId) {
            const oldParent = await this.parentRepo.findOne({ where: { userId: student.parentId } });
            if (oldParent) {
              await this.parentRepo.update(oldParent.id, {
                childrenIds: oldParent.childrenIds.filter((id) => id !== student.id),
              });
            }
          }
          // Link to new parent
          if (!newParent.childrenIds.includes(student.id)) {
            await this.parentRepo.update(newParent.id, {
              childrenIds: [...newParent.childrenIds, student.id],
            });
          }
          student.parentId = newParent.userId;
        }
      }
    }

    // Handle class change with history tracking
    if (dto.classId !== undefined && dto.classId !== student.classId) {
      // Close current history entry
      if (student.classId) {
        await this.classHistoryRepo
          .createQueryBuilder()
          .update()
          .set({ endDate: new Date() })
          .where('student_id = :studentId', { studentId: student.userId })
          .andWhere('end_date IS NULL')
          .execute();
      }

      // Open new history entry
      if (dto.classId) {
        const cls = await this.classRepo.findOne({ where: { id: dto.classId } });
        student.className = cls?.name ?? null;
        await this.classHistoryRepo.save({
          studentId: student.userId,
          classId: dto.classId,
          className: cls?.name ?? '',
          teacherName: cls?.teacherName ?? null,
          startDate: new Date(),
          endDate: null,
          reason: student.classId ? 'Sinif dəyişikliyi' : 'İlk təyin',
        });
      } else {
        student.className = null;
      }
    }

    const { classId, ...rest } = dto;
    Object.assign(student, rest);
    if (classId !== undefined) student.classId = classId;

    const saved = await this.studentRepo.save(student);

    if (
      dto.firstName !== undefined ||
      dto.lastName !== undefined ||
      dto.phone !== undefined ||
      dto.isActive !== undefined
    ) {
      await this.userRepo.update(student.userId, {
        ...(dto.firstName !== undefined && { firstName: dto.firstName }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      });
    }

    return { data: saved, message: 'Tələbə yeniləndi' };
  }

  async remove(
    id: string,
    user: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const student = await this.studentRepo.findOne({ where: { id } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');
    this.checkAccess(student, user);
    await this.studentRepo.remove(student);
    return { data: { deleted: true }, message: 'Tələbə silindi' };
  }

  async getClassHistory(studentId: string): Promise<{ data: object[] }> {
    const student = await this.studentRepo.findOne({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');

    const history = await this.classHistoryRepo.find({
      where: { studentId: student.userId },
      order: { startDate: 'DESC' },
    });

    return {
      data: history.map((record) => ({
        id: record.id,
        classId: record.classId,
        className: record.className,
        teacherName: record.teacherName,
        startDate: record.startDate,
        endDate: record.endDate,
        reason: record.reason,
        isCurrent: record.endDate === null,
        createdAt: record.createdAt,
      })),
    };
  }

  async getMyProfile(userId: string): Promise<{
    data: {
      className: string | null;
      studentNumber: string | null;
      teacherName: string | null;
      registeredAt: Date;
    };
  }> {
    const student = await this.studentRepo.findOne({ where: { userId } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');

    let teacherName: string | null = null;
    if (student.teacherId) {
      const teacher = await this.userRepo.findOne({
        where: { id: student.teacherId },
        select: ['firstName', 'lastName'],
      });
      if (teacher) teacherName = `${teacher.firstName} ${teacher.lastName}`;
    }

    return {
      data: {
        className: student.className,
        studentNumber: student.studentNumber,
        teacherName,
        registeredAt: student.createdAt,
      },
    };
  }

  private async generateStudentNumber(): Promise<string> {
    const count = await this.studentRepo.count();
    return `STD-${String(count + 1).padStart(4, '0')}`;
  }

  private checkAccess(student: Student, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (
      user.role === Role.COURSE &&
      student.organizationId !== user.organizationId
    ) {
      throw new ForbiddenException('Bu tələbəyə icazəniz yoxdur');
    }
    if (user.role === Role.TEACHER && student.teacherId !== user.id) {
      throw new ForbiddenException('Bu tələbəyə icazəniz yoxdur');
    }
    if (user.role === Role.PARENT && student.parentId !== user.id) {
      throw new ForbiddenException('Bu tələbəyə icazəniz yoxdur');
    }
    if (user.role === Role.STUDENT && student.userId !== user.id) {
      throw new ForbiddenException('Bu tələbəyə icazəniz yoxdur');
    }
  }
}
