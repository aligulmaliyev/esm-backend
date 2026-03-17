import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Exam } from './entities/exam.entity';
import { ExamQuestion } from './entities/exam-question.entity';
import { ExamAssignment } from './entities/exam-assignment.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { ExamRetry } from './entities/exam-retry.entity';
import { Question } from '../question-bank/entities/question.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Student } from '../student/entities/student.entity';
import { User } from '../../users/user.entity';
import {
  ExamStatus,
  ExamAttemptStatus,
  RetryType,
  Role,
  NotificationType,
} from '../../shared/types/enums';
import { NotificationService } from '../notification/notification.service';
import {
  AssignExamDto,
  CreateExamDto,
  ExamFilterDto,
  GradeDto,
  GrantRetryDto,
  UpdateExamDto,
  UpdateExamSettingsDto,
} from './dto/exam.dto';
import { PaginationMeta } from '../../shared/types/pagination';

// ── Response type shapes ───────────────────────────────────────────────────────

export interface ExamResultOverviewItem {
  examId: string;
  assignmentId: string;
  title: string;
  subject: string;
  className: string;
  classId: string;
  version: number;
  questionCount: number;
  duration: number;
  passingScore: number;
  maxAttempts: number;
  totalStudents: number;
  participatedCount: number;
  avgScore: number;
  passRate: number;
  passCount: number;
  needsGradingCount: number;
  statusLabel: 'upcoming' | 'active' | 'ended' | 'archived';
  startDate: string;
  endDate: string;
  topStudent: { name: string; score: number } | null;
  bottomStudent: { name: string; score: number } | null;
  distribution: Array<{ range: string; count: number; percent: number }>;
}

export interface ExamResultsResponse {
  exam: {
    id: string;
    title: string;
    passingScore: number;
    totalPoints: number;
    questionCount: number;
  };
  assignment: {
    startDate: string;
    endDate: string;
    classId: string;
    className: string;
  };
  students: Array<{
    studentId: string;
    studentName: string;
    attempted: boolean;
    attempt: {
      id: string;
      status: string;
      score: number | null;
      percentage: number | null;
      passed: boolean | null;
      startedAt: string;
      submittedAt: string | null;
      needsManualGrading: boolean;
      attemptNumber: number;
    } | null;
  }>;
  stats: {
    totalStudents: number;
    participated: number;
    avgScore: number;
    passRate: number;
    passCount: number;
    needsGrading: number;
  };
}

export interface GradeAttemptResponse {
  attemptId: string;
  score: number;
  percentage: number;
  passed: boolean;
  status: 'GRADED';
}

export interface ExamRetryPermission {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  grantedBy: string;
  grantedByName: string;
  grantedAt: string;
  retryType: string;
  customTimeLimit: number | null;
  previousResultAction: string;
  reason: string | null;
  reasonText: string | null;
  teacherNote: string | null;
  deadline: string;
  status: string;
  usedAt: string | null;
  newAttemptId: string | null;
}

export interface ProctorEvent {
  type: string;
  message: string;
  timestamp: string;
  severity: string;
  detail?: string;
}

export interface ExamActivityLog {
  examId: string;
  studentId: string;
  studentName: string;
  startedAt: string;
  submittedAt?: string;
  events: ProctorEvent[];
  integrityScore: number;
  flagCount: number;
  tabSwitchCount: number;
  copyAttemptCount: number;
  suspiciousBehaviors: string[];
}

// ── Score distribution ranges ──────────────────────────────────────────────────

const DIST_RANGES = [
  { range: '0-20', min: 0, max: 20 },
  { range: '21-40', min: 21, max: 40 },
  { range: '41-60', min: 41, max: 60 },
  { range: '61-80', min: 61, max: 80 },
  { range: '81-100', min: 81, max: 100 },
];

// Attempt status priority for best-attempt selection: GRADED > SUBMITTED > others
const statusPriority = (s: string): number =>
  s === 'GRADED' ? 3 : s === 'SUBMITTED' ? 2 : 1;

@Injectable()
export class ExamService {
  constructor(
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(ExamQuestion)
    private examQuestionRepo: Repository<ExamQuestion>,
    @InjectRepository(ExamAssignment)
    private assignmentRepo: Repository<ExamAssignment>,
    @InjectRepository(ExamAttempt) private attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(ExamRetry) private retryRepo: Repository<ExamRetry>,
    @InjectRepository(Question) private questionRepo: Repository<Question>,
    @InjectRepository(ClassEntity) private classRepo: Repository<ClassEntity>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    private notificationService: NotificationService,
  ) {}

  // ── List / single ──────────────────────────────────────────────────────────

  async findAll(
    user: User,
    filter: ExamFilterDto,
  ): Promise<{ data: Exam[]; meta: PaginationMeta }> {
    const qb = this.examRepo.createQueryBuilder('exam');

    switch (user.role) {
      case Role.SUPER_ADMIN:
        break;
      case Role.COURSE:
        qb.andWhere('exam.organization_id = :orgId', {
          orgId: user.organizationId,
        });
        break;
      case Role.TEACHER:
        qb.andWhere('exam.teacher_id = :teacherId', { teacherId: user.id });
        break;
      default:
        qb.andWhere('1=0');
    }

    if (filter.search)
      qb.andWhere('exam.title ILIKE :search', { search: `%${filter.search}%` });
    if (filter.status)
      qb.andWhere('exam.status = :status', { status: filter.status });
    if (filter.teacherId)
      qb.andWhere('exam.teacher_id = :filteredTeacherId', {
        filteredTeacherId: filter.teacherId,
      });

    qb.orderBy('exam.created_at', 'DESC');

    const page = filter.page ?? 1;
    const limit = filter.limit ?? filter.perPage ?? 20;
    const total = await qb.getCount();
    const totalPages = Math.ceil(total / limit);
    qb.skip((page - 1) * limit).take(limit);
    const data = await qb.getMany();

    return {
      data,
      meta: {
        total,
        page,
        perPage: limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(
    id: string,
    user: User,
  ): Promise<{ data: Exam & { questions: ExamQuestion[]; hasAttempts: boolean; attemptCount: number } }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const questions = await this.examQuestionRepo.find({
      where: { examId: id },
      relations: ['question'],
      order: { order: 'ASC' },
    });

    const attemptCount = await this.attemptRepo.count({ where: { examId: id } });

    return { data: { ...exam, questions, hasAttempts: attemptCount > 0, attemptCount } };
  }

  // ── Create / Update / Delete ────────────────────────────────────────────────

  async create(
    dto: CreateExamDto,
    user: User,
  ): Promise<{ data: Exam; message: string }> {
    const questionItems: Array<{ questionId: string; order: number; points: number }> =
      dto.questions?.length
        ? dto.questions
        : (dto.questionIds ?? []).map((qId, idx) => ({ questionId: qId, order: idx, points: 10 }));

    const exam = this.examRepo.create({
      title: dto.title,
      description: dto.description ?? null,
      bankId: dto.bankId ?? null,
      teacherId: user.id,
      organizationId: user.organizationId ?? null,
      duration: dto.duration ?? 60,
      passingScore: dto.passingScore ?? 50,
      shuffleQuestions: dto.shuffleQuestions ?? true,
      shuffleOptions: dto.shuffleOptions ?? true,
      allowBackNavigation: dto.allowBackNavigation ?? true,
      showResults: dto.showResults ?? true,
      showCorrectAnswers: dto.showCorrectAnswers ?? false,
      maxAttempts: dto.maxAttempts ?? 1,
      adaptiveMode: dto.adaptiveMode ?? false,
      proctorConfig: dto.proctorConfig ?? null,
      version: 1,
      parentExamId: null,
      questionCount: questionItems.length,
      totalPoints: 0,
    });
    const savedExam = await this.examRepo.save(exam);

    let totalPoints = 0;
    if (questionItems.length > 0) {
      const examQuestions = questionItems.map((item) => {
        totalPoints += item.points;
        return this.examQuestionRepo.create({
          examId: savedExam.id,
          questionId: item.questionId,
          order: item.order,
          points: item.points,
        });
      });
      await this.examQuestionRepo.save(examQuestions);
      await this.examRepo.update(savedExam.id, { totalPoints });
      savedExam.totalPoints = totalPoints;
    }

    return { data: savedExam, message: 'İmtahan yaradıldı' };
  }

  async update(
    id: string,
    dto: UpdateExamDto,
    user: User,
  ): Promise<{ data: Exam; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    if (exam.status === ExamStatus.ARCHIVED) {
      throw new BadRequestException(
        'Arxivlənmiş imtahan edit edilə bilməz. Əvvəlcə qaralamaya bərpa edin.',
      );
    }

    const attemptCount = await this.attemptRepo.count({ where: { examId: id } });
    if (attemptCount > 0) {
      throw new BadRequestException(
        `Bu imtahana ${attemptCount} cəhd edilib. Edit etmək üçün "Yeni versiya yarat" seçin.`,
      );
    }

    const { questionIds, questions, ...rest } = dto;
    Object.assign(exam, rest);

    if (questions !== undefined || questionIds !== undefined) {
      await this.examQuestionRepo.delete({ examId: id });
      const questionItems: Array<{ questionId: string; order: number; points: number }> =
        questions?.length
          ? questions
          : (questionIds ?? []).map((qId, idx) => ({ questionId: qId, order: idx, points: 10 }));
      if (questionItems.length > 0) {
        let totalPoints = 0;
        const eq = questionItems.map((item) => {
          totalPoints += item.points;
          return this.examQuestionRepo.create({
            examId: id,
            questionId: item.questionId,
            order: item.order,
            points: item.points,
          });
        });
        await this.examQuestionRepo.save(eq);
        exam.questionCount = questionItems.length;
        exam.totalPoints = totalPoints;
      }
    }

    const saved = await this.examRepo.save(exam);
    return { data: saved, message: 'İmtahan yeniləndi' };
  }

  async updateSettings(
    id: string,
    dto: UpdateExamSettingsDto,
    user: User,
  ): Promise<{ data: Exam; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    if (exam.status === ExamStatus.ARCHIVED) {
      throw new BadRequestException('Arxivlənmiş imtahan edit edilə bilməz.');
    }

    Object.assign(exam, dto);
    const saved = await this.examRepo.save(exam);
    return { data: saved, message: 'İmtahan tənzimləmələri yeniləndi' };
  }

  async remove(
    id: string,
    user: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);
    await this.examQuestionRepo.delete({ examId: id });
    await this.assignmentRepo.delete({ examId: id });
    await this.examRepo.remove(exam);
    return { data: { deleted: true }, message: 'İmtahan silindi' };
  }

  async publish(
    id: string,
    user: User,
  ): Promise<{ data: Exam; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);
    if (exam.status === ExamStatus.PUBLISHED) {
      return { data: exam, message: 'İmtahan artıq dərc edilib' };
    }
    // DRAFT and ARCHIVED can both be published directly
    exam.status = ExamStatus.PUBLISHED;
    const saved = await this.examRepo.save(exam);
    return { data: saved, message: 'İmtahan dərc edildi' };
  }

  async archive(
    id: string,
    user: User,
  ): Promise<{ data: Exam; message: string; warnings?: string[] }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const inProgressCount = await this.attemptRepo.count({
      where: { examId: id, status: ExamAttemptStatus.IN_PROGRESS },
    });

    exam.status = ExamStatus.ARCHIVED;
    const saved = await this.examRepo.save(exam);
    return {
      data: saved,
      message:
        inProgressCount > 0
          ? `İmtahan arxivləndi (${inProgressCount} aktiv cəhd var — onlar tamamlana bilər)`
          : 'İmtahan arxivləndi',
      warnings:
        inProgressCount > 0
          ? [`${inProgressCount} tələbə imtahan verməkdədir`]
          : [],
    };
  }

  async unarchive(
    id: string,
    user: User,
  ): Promise<{ data: Exam; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    if (exam.status !== ExamStatus.ARCHIVED) {
      throw new BadRequestException('Yalnız arxivlənmiş imtahan aktiv edilə bilər');
    }

    exam.status = ExamStatus.DRAFT;
    const saved = await this.examRepo.save(exam);
    return { data: saved, message: 'İmtahan qaralama kimi bərpa edildi' };
  }

  async createNewVersion(
    id: string,
    user: User,
  ): Promise<{ data: Exam; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const newExam = this.examRepo.create({
      ...exam,
      id: undefined,
      status: ExamStatus.DRAFT,
      version: (exam.version ?? 1) + 1,
      parentExamId: id,
    });
    const savedExam = await this.examRepo.save(newExam);

    const questions = await this.examQuestionRepo.find({
      where: { examId: id },
    });
    if (questions.length > 0) {
      await this.examQuestionRepo.save(
        questions.map((eq) =>
          this.examQuestionRepo.create({
            examId: savedExam.id,
            questionId: eq.questionId,
            order: eq.order,
            points: eq.points,
          }),
        ),
      );
    }

    return { data: savedExam, message: 'Yeni versiya yaradıldı' };
  }

  async getVersions(id: string, user: User): Promise<{ data: Exam[] }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);
    const rootId = exam.parentExamId ?? id;
    const data = await this.examRepo.find({
      where: [{ id: rootId }, { parentExamId: rootId }],
      order: { version: 'ASC' },
    });
    return { data };
  }

  // ── Assignment ──────────────────────────────────────────────────────────────

  async assign(
    id: string,
    dto: AssignExamDto,
    user: User,
  ): Promise<{ data: ExamAssignment[]; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    // Helper: upsert one assignment record
    const upsertOne = async (
      targetType: 'class' | 'student',
      classId: string | null,
      studentId: string | null,
    ): Promise<ExamAssignment> => {
      const existing = await this.assignmentRepo.findOne({
        where: {
          examId: id,
          ...(targetType === 'class' ? { classId: classId! } : { studentId: studentId! }),
          targetType,
        },
      });

      if (existing) {
        if (!dto.reassign) {
          throw new ConflictException({
            code: 'ALREADY_ASSIGNED',
            assignmentId: existing.id,
            message:
              targetType === 'student'
                ? 'Bu tələbəyə bu imtahan artıq təyin edilib'
                : 'Bu sinifə bu imtahan artıq təyin edilib',
          });
        }
        // Reassign: delete all duplicate records for this exam+target, keep one updated
        const allDupes = await this.assignmentRepo.find({
          where: {
            examId: id,
            ...(targetType === 'class' ? { classId: classId! } : { studentId: studentId! }),
            targetType,
          },
        });
        // Delete extras, keep the first one
        const [keep, ...extras] = allDupes;
        if (extras.length > 0) {
          await this.assignmentRepo.delete(extras.map((e) => e.id));
        }
        await this.assignmentRepo.update(keep.id, { startDate, endDate });
        return { ...keep, startDate, endDate };
      }

      return this.assignmentRepo.create({
        examId: id,
        targetType,
        classId,
        studentId,
        courseId: null,
        startDate,
        endDate,
      });
    };

    const assignments: ExamAssignment[] = [];

    if (dto.classIds && dto.classIds.length > 0) {
      for (const classId of dto.classIds) {
        assignments.push(await upsertOne('class', classId, null));
      }
    } else if (dto.studentIds && dto.studentIds.length > 0) {
      for (const studentId of dto.studentIds) {
        assignments.push(await upsertOne('student', null, studentId));
      }
    } else if (dto.classId) {
      assignments.push(await upsertOne('class', dto.classId, null));
    } else if (dto.studentId) {
      assignments.push(await upsertOne('student', null, dto.studentId));
    }

    // Save only new (non-existing) records; updated ones were already persisted
    const newRecords = assignments.filter((a) => !a.id);
    const saved = newRecords.length > 0
      ? await this.assignmentRepo.save(newRecords)
      : assignments;

    // Notify students
    const allClassIds = [
      ...(dto.classIds ?? []),
      ...(dto.classId ? [dto.classId] : []),
    ];
    const allStudentIds = [
      ...(dto.studentIds ?? []),
      ...(dto.studentId ? [dto.studentId] : []),
    ];

    // When reassigning, auto-grant a retry permission for each affected student
    // so they can start a new attempt within the new date window
    if (dto.reassign) {
      const studentsForRetry: Student[] = [];
      if (allClassIds.length > 0) {
        const cs = await this.studentRepo.find({ where: { classId: In(allClassIds) } });
        studentsForRetry.push(...cs);
      }
      if (allStudentIds.length > 0) {
        const ss = await this.studentRepo.find({ where: { id: In(allStudentIds) } });
        studentsForRetry.push(...ss);
      }
      for (const student of studentsForRetry) {
        // Revoke any existing granted retry first to avoid stacking
        await this.retryRepo.update(
          { examId: id, studentId: student.id, status: 'granted' },
          { status: 'expired' },
        );
        // Grant a fresh retry valid through the new end date
        const retry = this.retryRepo.create({
          examId: id,
          studentId: student.id,
          studentName: `${student.firstName ?? ''} ${student.lastName ?? ''}`.trim(),
          grantedBy: user.id,
          grantedByName: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim(),
          retryType: RetryType.SAME_VERSION,
          previousResultAction: 'keep',
          reason: 'teacher_decision',
          teacherNote: 'İmtahan yenidən təyin edildi',
          deadline: endDate,
          status: 'granted',
          customTimeLimit: null,
          reasonText: null,
          usedAt: null,
          newAttemptId: null,
        });
        await this.retryRepo.save(retry);
      }
    }

    const studentsToNotify: Student[] = [];
    if (allClassIds.length > 0) {
      const classStudents = await this.studentRepo.find({
        where: { classId: In(allClassIds) },
      });
      studentsToNotify.push(...classStudents);
    }
    if (allStudentIds.length > 0) {
      const directStudents = await this.studentRepo.find({
        where: { id: In(allStudentIds) },
      });
      studentsToNotify.push(...directStudents);
    }

    for (const student of studentsToNotify) {
      if (student.userId) {
        void this.notificationService.create({
          userId: student.userId,
          type: NotificationType.EXAM_ASSIGNED,
          title: 'Yeni imtahan təyin olundu',
          message: `"${exam.title}" imtahanı sizə təyin olundu`,
          metadata: { examId: exam.id, examTitle: exam.title },
          actionUrl: '/student/exams',
        });
      }
    }

    return { data: saved, message: 'İmtahan təyin edildi' };
  }

  async getAssignments(
    id: string,
    user: User,
  ): Promise<{ data: ExamAssignment[] }> {
    const exam = await this.examRepo.findOne({ where: { id } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);
    const data = await this.assignmentRepo.find({ where: { examId: id } });
    return { data };
  }

  // ── Results overview ───────────────────────────────────────────────────────

  async getResultsOverview(
    user: User,
  ): Promise<{ data: ExamResultOverviewItem[] }> {
    const exams = await this.examRepo.find({ where: { teacherId: user.id } });
    if (exams.length === 0) return { data: [] };

    const examIds = exams.map((exam) => exam.id);
    const examMap = new Map(exams.map((exam) => [exam.id, exam]));

    const assignments = await this.assignmentRepo.find({
      where: { examId: In(examIds) },
    });
    const classAssignments = assignments.filter((a) => a.classId);
    const studentAssignments = assignments.filter(
      (a) => a.targetType === 'student' && a.studentId,
    );

    if (classAssignments.length === 0 && studentAssignments.length === 0) {
      return { data: [] };
    }

    const classIds = [...new Set(classAssignments.map((a) => a.classId!))];
    const [classes, students, attempts] = await Promise.all([
      classIds.length > 0
        ? this.classRepo.find({ where: { id: In(classIds) } })
        : Promise.resolve([]),
      classIds.length > 0
        ? this.studentRepo.find({ where: { classId: In(classIds) } })
        : Promise.resolve([]),
      this.attemptRepo.find({ where: { examId: In(examIds) } }),
    ]);

    const classMap = new Map(classes.map((cls) => [cls.id, cls]));
    const now = new Date();
    const result: ExamResultOverviewItem[] = [];

    for (const assignment of classAssignments) {
      const exam = examMap.get(assignment.examId);
      if (!exam) continue;

      const cls = classMap.get(assignment.classId!);
      const classStudents = students.filter(
        (student) => student.classId === assignment.classId,
      );
      const studentIds = new Set(classStudents.map((student) => student.id));
      const studentNameMap = new Map(
        classStudents.map((student) => [
          student.id,
          `${student.firstName} ${student.lastName}`,
        ]),
      );

      const examAttempts = attempts.filter(
        (attempt) =>
          attempt.examId === assignment.examId &&
          studentIds.has(attempt.studentId),
      );
      const participated = new Set(
        examAttempts.map((attempt) => attempt.studentId),
      );
      // Best completed attempt per student (GRADED > SUBMITTED, then higher score)
      const bestByStudent = new Map<string, ExamAttempt>();
      for (const a of examAttempts) {
        if (a.status === ExamAttemptStatus.IN_PROGRESS) continue;
        const existing = bestByStudent.get(a.studentId);
        if (!existing) { bestByStudent.set(a.studentId, a); continue; }
        const ap = statusPriority(a.status), ep = statusPriority(existing.status);
        if (ap > ep || (ap === ep && (a.percentage ?? 0) > (existing.percentage ?? 0))) {
          bestByStudent.set(a.studentId, a);
        }
      }
      const bestAttempts = [...bestByStudent.values()];
      const graded = bestAttempts.filter(
        (attempt) =>
          attempt.status === ExamAttemptStatus.GRADED ||
          (attempt.status === ExamAttemptStatus.SUBMITTED &&
            attempt.score !== null &&
            attempt.score > 0),
      );

      const avgScore =
        graded.length > 0
          ? Math.round(
              graded.reduce(
                (sum, attempt) => sum + (attempt.percentage ?? 0),
                0,
              ) / graded.length,
            )
          : 0;
      const passCount = graded.filter(
        (attempt) => (attempt.percentage ?? 0) >= exam.passingScore,
      ).length;
      const passRate =
        graded.length > 0 ? Math.round((passCount / graded.length) * 100) : 0;
      const needsGradingCount = bestAttempts.filter(
        (attempt) => attempt.status === ExamAttemptStatus.SUBMITTED,
      ).length;

      const sorted = [...graded].sort(
        (attemptA, attemptB) =>
          (attemptB.percentage ?? 0) - (attemptA.percentage ?? 0),
      );
      const topAttempt = sorted[0];
      const botAttempt = sorted.length > 1 ? sorted[sorted.length - 1] : null;
      const topStudent = topAttempt
        ? {
            name: studentNameMap.get(topAttempt.studentId) ?? 'Tələbə',
            score: topAttempt.percentage ?? 0,
          }
        : null;
      const bottomStudent = botAttempt
        ? {
            name: studentNameMap.get(botAttempt.studentId) ?? 'Tələbə',
            score: botAttempt.percentage ?? 0,
          }
        : null;

      const distribution = DIST_RANGES.map(({ range, min, max }) => {
        const count = graded.filter(
          (attempt) =>
            (attempt.percentage ?? 0) >= min &&
            (attempt.percentage ?? 0) <= max,
        ).length;
        return {
          range,
          count,
          percent:
            graded.length > 0 ? Math.round((count / graded.length) * 100) : 0,
        };
      });

      let statusLabel: ExamResultOverviewItem['statusLabel'];
      if (exam.status === ExamStatus.ARCHIVED) statusLabel = 'archived';
      else if (now < assignment.startDate) statusLabel = 'upcoming';
      else if (now > assignment.endDate) statusLabel = 'ended';
      else statusLabel = 'active';

      result.push({
        examId: exam.id,
        assignmentId: assignment.id,
        title: exam.title,
        subject: cls?.subject ?? exam.title,
        className: cls?.name ?? 'Sinif',
        classId: assignment.classId!,
        version: exam.version ?? 1,
        questionCount: exam.questionCount,
        duration: exam.duration,
        passingScore: exam.passingScore,
        maxAttempts: exam.maxAttempts,
        totalStudents: classStudents.length,
        participatedCount: participated.size,
        avgScore,
        passRate,
        passCount,
        needsGradingCount,
        statusLabel,
        startDate: assignment.startDate.toISOString(),
        endDate: assignment.endDate.toISOString(),
        topStudent,
        bottomStudent,
        distribution,
      });
    }

    // ── Student assignments overview ──────────────────────────────────────────
    if (studentAssignments.length > 0) {
      const examStudentMap = new Map<string, ExamAssignment[]>();
      for (const sa of studentAssignments) {
        const arr = examStudentMap.get(sa.examId) ?? [];
        arr.push(sa);
        examStudentMap.set(sa.examId, arr);
      }

      for (const [eId, sAssignments] of examStudentMap) {
        const exam = examMap.get(eId);
        if (!exam) continue;

        // Skip if already added via class assignment
        if (result.some((r) => r.examId === eId)) continue;

        const directIds = sAssignments.map((a) => a.studentId!).filter(Boolean);
        const directStudents = await this.studentRepo.find({
          where: { id: In(directIds) },
        });
        const studentIds = new Set(directStudents.map((s) => s.id));
        const studentNameMap = new Map(
          directStudents.map((s) => [
            s.id,
            `${s.firstName} ${s.lastName}`,
          ]),
        );

        const examAttempts = attempts.filter(
          (a) => a.examId === eId && studentIds.has(a.studentId),
        );
        const participated = new Set(examAttempts.map((a) => a.studentId));
        // Best completed attempt per student (GRADED > SUBMITTED, then higher score)
        const bestByStudentSA = new Map<string, ExamAttempt>();
        for (const a of examAttempts) {
          if (a.status === ExamAttemptStatus.IN_PROGRESS) continue;
          const existing = bestByStudentSA.get(a.studentId);
          if (!existing) { bestByStudentSA.set(a.studentId, a); continue; }
          const ap = statusPriority(a.status), ep = statusPriority(existing.status);
          if (ap > ep || (ap === ep && (a.percentage ?? 0) > (existing.percentage ?? 0))) {
            bestByStudentSA.set(a.studentId, a);
          }
        }
        const bestAttemptsSA = [...bestByStudentSA.values()];
        const graded = bestAttemptsSA.filter(
          (a) =>
            a.status === ExamAttemptStatus.GRADED ||
            (a.status === ExamAttemptStatus.SUBMITTED &&
              a.score !== null &&
              a.score > 0),
        );
        const avgScore =
          graded.length > 0
            ? Math.round(
                graded.reduce((s, a) => s + (a.percentage ?? 0), 0) /
                  graded.length,
              )
            : 0;
        const passCount = graded.filter(
          (a) => (a.percentage ?? 0) >= exam.passingScore,
        ).length;
        const passRate =
          graded.length > 0
            ? Math.round((passCount / graded.length) * 100)
            : 0;
        const needsGradingCount = bestAttemptsSA.filter(
          (a) => a.status === ExamAttemptStatus.SUBMITTED,
        ).length;

        const sorted = [...graded].sort(
          (a, b) => (b.percentage ?? 0) - (a.percentage ?? 0),
        );
        const topAttempt = sorted[0];
        const botAttempt = sorted.length > 1 ? sorted[sorted.length - 1] : null;

        const firstAssignment = sAssignments[0];
        let statusLabel: ExamResultOverviewItem['statusLabel'];
        if (exam.status === ExamStatus.ARCHIVED) statusLabel = 'archived';
        else if (now < firstAssignment.startDate) statusLabel = 'upcoming';
        else if (now > firstAssignment.endDate) statusLabel = 'ended';
        else statusLabel = 'active';

        result.push({
          examId: exam.id,
          assignmentId: firstAssignment.id,
          title: exam.title,
          subject: exam.title,
          className: `Fərdi (${directStudents.length} tələbə)`,
          classId: '',
          version: exam.version ?? 1,
          questionCount: exam.questionCount,
          duration: exam.duration,
          passingScore: exam.passingScore,
          maxAttempts: exam.maxAttempts,
          totalStudents: directStudents.length,
          participatedCount: participated.size,
          avgScore,
          passRate,
          passCount,
          needsGradingCount,
          statusLabel,
          startDate: firstAssignment.startDate.toISOString(),
          endDate: firstAssignment.endDate.toISOString(),
          topStudent: topAttempt
            ? {
                name: studentNameMap.get(topAttempt.studentId) ?? 'Tələbə',
                score: topAttempt.percentage ?? 0,
              }
            : null,
          bottomStudent: botAttempt
            ? {
                name: studentNameMap.get(botAttempt.studentId) ?? 'Tələbə',
                score: botAttempt.percentage ?? 0,
              }
            : null,
          distribution: DIST_RANGES.map(({ range, min, max }) => {
            const count = graded.filter(
              (a) =>
                (a.percentage ?? 0) >= min && (a.percentage ?? 0) <= max,
            ).length;
            return {
              range,
              count,
              percent:
                graded.length > 0
                  ? Math.round((count / graded.length) * 100)
                  : 0,
            };
          }),
        });
      }
    }

    return { data: result };
  }

  // ── Per-exam structured results ────────────────────────────────────────────

  async getResults(
    examId: string,
    user: User,
  ): Promise<{ data: any }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const assignments = await this.assignmentRepo.find({ where: { examId } });
    const classAssignment = assignments.find((a) => a.classId);
    const studentAssignments = assignments.filter(
      (a) => a.targetType === 'student' && a.studentId,
    );

    // ── Collect all students (class + direct student assignments) ──
    const allStudents: Student[] = [];
    const seenIds = new Set<string>();
    let cls: ClassEntity | null = null;

    if (classAssignment?.classId) {
      cls = await this.classRepo.findOne({
        where: { id: classAssignment.classId },
      });
      const classStudents = await this.studentRepo.find({
        where: { classId: classAssignment.classId },
      });
      for (const s of classStudents) {
        if (!seenIds.has(s.id)) {
          allStudents.push(s);
          seenIds.add(s.id);
        }
      }
    }

    const directStudentIds = studentAssignments
      .map((a) => a.studentId!)
      .filter(Boolean);
    if (directStudentIds.length > 0) {
      const directStudents = await this.studentRepo.find({
        where: { id: In(directStudentIds) },
      });
      for (const s of directStudents) {
        if (!seenIds.has(s.id)) {
          allStudents.push(s);
          seenIds.add(s.id);
        }
      }
    }

    const examQuestions = await this.examQuestionRepo.find({
      where: { examId },
      relations: ['question'],
      order: { order: 'ASC' },
    });

    const rawAttempts = await this.attemptRepo.find({ where: { examId } });
    // Best attempt per student: isCanonical=true wins; else GRADED > SUBMITTED > highest score
    const attemptMap = new Map<string, ExamAttempt>();
    for (const a of rawAttempts) {
      if (a.status === ExamAttemptStatus.IN_PROGRESS) continue;
      const existing = attemptMap.get(a.studentId);
      // Canonical attempt always wins
      if (a.isCanonical) {
        attemptMap.set(a.studentId, a);
        continue;
      }
      if (existing?.isCanonical) continue;
      if (!existing) {
        attemptMap.set(a.studentId, a);
        continue;
      }
      const ap = statusPriority(a.status);
      const ep = statusPriority(existing.status);
      if (ap > ep || (ap === ep && (a.percentage ?? 0) > (existing.percentage ?? 0))) {
        attemptMap.set(a.studentId, a);
      }
    }

    const firstAssignment = classAssignment ?? studentAssignments[0] ?? null;

    // ── Student rows ──
    const studentRows = allStudents.map((student) => {
      const attempt = attemptMap.get(student.id);
      const studentAttempts = rawAttempts.filter((a) => a.studentId === student.id);
      if (!attempt) {
        return {
          studentId: student.id,
          studentName: `${student.firstName} ${student.lastName}`,
          attempted: false,
          attemptCount: studentAttempts.length,
          allAttempts: studentAttempts.map((a) => ({
            id: a.id,
            attemptNumber: a.attemptNumber ?? 1,
            status: a.status as string,
            score: a.score,
            percentage: a.percentage,
            submittedAt: a.submittedAt?.toISOString() ?? null,
            isCanonical: a.isCanonical ?? false,
          })),
          attempt: null,
        };
      }

      const pct =
        attempt.percentage ??
        (exam.totalPoints > 0
          ? Math.round(((attempt.score ?? 0) / exam.totalPoints) * 100)
          : 0);

      const durationMs =
        attempt.submittedAt && attempt.startedAt
          ? new Date(attempt.submittedAt).getTime() -
            new Date(attempt.startedAt).getTime()
          : 0;

      const answers = Array.isArray(attempt.answers)
        ? (attempt.answers as Array<{ questionId: string; answer: unknown; timeSpent?: number }>)
        : [];


      const isNeedsGrading = attempt.status === ExamAttemptStatus.SUBMITTED;
      const submittedAtIso = attempt.submittedAt?.toISOString() ?? '';

      const perQuestion = examQuestions.map((eq) => {
        const q = eq.question;
        const ans = answers.find((a) => a.questionId === eq.id || a.questionId === eq.questionId || a.questionId === (q as { id?: string } | null)?.id);

        let earned: number | null = null;
        let correct: boolean | null = null;

        if (ans && typeof (ans as unknown as Record<string, unknown>).earned === 'number') {
          earned = (ans as unknown as Record<string, unknown>).earned as number;
          const ansRec = ans as unknown as Record<string, unknown>;
          correct = (ansRec.correct as boolean | undefined) ?? (earned > 0);
        } else if (q && ans) {
          const ansRec = ans as unknown as Record<string, unknown>;
          const studentAnswer = ansRec.answer ?? null;
          const qType = (q as unknown as Record<string, unknown>).type as string;
          const correctAnswer = (q as unknown as Record<string, unknown>).correctAnswer;
          const qPoints = eq.points;

          if (qType === 'MCQ' || qType === 'SINGLE_CHOICE') {
            const correctRec = correctAnswer as Record<string, unknown> | null;
            const correctOptionId = correctRec?.correctOptionId ?? correctRec?.optionId ?? correctRec?.selectedOptionId ?? correctAnswer;
            const studentOptionId = typeof studentAnswer === 'object' && studentAnswer !== null
              ? ((studentAnswer as Record<string, unknown>)?.selectedOptionId ?? (studentAnswer as Record<string, unknown>)?.optionId)
              : (studentAnswer ?? null);
            correct = studentOptionId !== null && String(correctOptionId) === String(studentOptionId);
            earned = correct ? qPoints : 0;
          } else if (qType === 'TRUE_FALSE') {
            const correctRec = correctAnswer as Record<string, unknown> | null;
            const correctVal = String(correctRec?.correct ?? correctRec?.isTrue ?? correctRec?.value ?? correctAnswer);
            const studentRec = typeof studentAnswer === 'object' && studentAnswer !== null ? (studentAnswer as Record<string, unknown>) : null;
            const studentVal = String(studentRec?.answer ?? studentRec?.value ?? studentAnswer);
            correct = correctVal === studentVal;
            earned = correct ? qPoints : 0;
          } else if (qType === 'MULTIPLE_CHOICE' || qType === 'MULTI_SELECT') {
            const correctRec = correctAnswer as Record<string, unknown> | null;
            const correctIds = new Set<string>(((correctRec?.correctOptionIds ?? correctRec?.optionIds ?? []) as unknown[]).map(String));
            const studentAnswerRec = typeof studentAnswer === 'object' && studentAnswer !== null ? (studentAnswer as Record<string, unknown>) : {};
            const studentRawIds = (studentAnswerRec?.selectedOptionIds ?? studentAnswerRec?.optionIds ?? []) as unknown[];
            const studentIds = new Set<string>(studentRawIds.map(String));
            correct = correctIds.size === studentIds.size && [...correctIds].every((id) => studentIds.has(id));
            earned = correct ? qPoints : 0;
          } else if (qType === 'FILL_BLANK') {
            const correctRec = correctAnswer as Record<string, unknown> | null;
            const blanks = (correctRec?.blanks ?? []) as Array<{ index: number; answers: string[]; caseSensitive?: boolean }>;
            if (blanks.length > 0) {
              const studentBlanks = (typeof studentAnswer === 'object' && studentAnswer !== null
                ? ((studentAnswer as Record<string, unknown>)?.blanks ?? [])
                : []) as Array<{ index: number; value: string }>;
              const ppb = qPoints / blanks.length;
              let fillEarned = 0;
              for (const blank of blanks) {
                const sb = studentBlanks.find((b) => b.index === blank.index);
                if (sb) {
                  const match = blank.caseSensitive
                    ? blank.answers.includes(sb.value)
                    : blank.answers.some((a) => a.toLowerCase() === (sb.value ?? '').toLowerCase());
                  if (match) fillEarned += ppb;
                }
              }
              earned = Math.round(fillEarned);
              correct = earned === qPoints;
            }
          } else if (qType === 'MATCHING') {
            const correctRec = correctAnswer as Record<string, unknown> | null;
            const correctPairs = (correctRec?.pairs ?? []) as Array<{ left: string; right: string }>;
            if (correctPairs.length > 0) {
              const studentRec = typeof studentAnswer === 'object' && studentAnswer !== null ? (studentAnswer as Record<string, unknown>) : {};
              const studentPairs = (studentRec?.pairs ?? studentRec?.matches ?? []) as Array<{ left: string; right: string }>;
              const ppPair = qPoints / correctPairs.length;
              let matchEarned = 0;
              for (const cp of correctPairs) {
                const sp = studentPairs.find((p) => p.left === cp.left);
                if (sp && sp.right === cp.right) matchEarned += ppPair;
              }
              earned = parseFloat(matchEarned.toFixed(2));
              correct = earned >= qPoints;
            }
          } else if (qType === 'ORDERING') {
            const correctRec = correctAnswer as Record<string, unknown> | null;
            const correctOrder = (correctRec?.correctOrder ?? []) as string[];
            const studentRec = typeof studentAnswer === 'object' && studentAnswer !== null ? (studentAnswer as Record<string, unknown>) : {};
            const studentOrder = (studentRec?.order ?? studentRec?.items ?? []) as string[];
            correct = correctOrder.length > 0 &&
              correctOrder.length === studentOrder.length &&
              correctOrder.every((id, i) => id === studentOrder[i]);
            earned = correct ? qPoints : 0;
          }
          // SHORT_ANSWER, ESSAY, OPEN_ENDED → null remains (manual grading)
        }

        const ansRec2 = ans as unknown as Record<string, unknown> | null;
        const qRec = q as unknown as Record<string, unknown> | null;
        const correctAnswerRec = qRec?.correctAnswer as Record<string, unknown> | null;
        return {
          questionId: eq.questionId,
          examQuestionId: eq.id,
          order: eq.order,
          points: eq.points,
          earned,
          correct,
          type: qRec?.type as string ?? 'MCQ',
          questionText: ((qRec?.text as string) ?? 'Sual').slice(0, 100),
          options: (qRec?.options ?? []) as Array<{ id: string; text: string }>,
          correctOptionId: correctAnswerRec?.correctOptionId as string | undefined,
          correctOptionIds: (correctAnswerRec?.correctOptionIds ?? []) as string[],
          studentAnswer: ansRec2 ? (ansRec2.answer ?? null) : null,
          answered: ansRec2 ? (
            ansRec2.answer !== null &&
            ansRec2.answer !== undefined &&
            (typeof ansRec2.answer !== 'object' || Object.keys(ansRec2.answer as object).length > 0)
          ) : false,
          isManualOverride: !!(ansRec2?.isManualOverride),
        };
      });

      return {
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        attempted: true,
        attemptCount: studentAttempts.length,
        allAttempts: studentAttempts.map((a) => ({
          id: a.id,
          attemptNumber: a.attemptNumber ?? 1,
          status: a.status as string,
          score: a.score,
          percentage: a.percentage,
          submittedAt: a.submittedAt?.toISOString() ?? null,
          isCanonical: a.isCanonical ?? false,
        })),
        // Top-level fields for grading-page.tsx
        needsGrading: isNeedsGrading,
        submittedAt: submittedAtIso,
        perQuestion,
        attempt: {
          id: attempt.id,
          status: attempt.status as string,
          score: attempt.score,
          percentage: pct,
          passed: pct >= exam.passingScore,
          startedAt: attempt.startedAt.toISOString(),
          submittedAt: submittedAtIso || null,
          needsManualGrading: isNeedsGrading,
          needsGrading: isNeedsGrading,
          attemptNumber: attempt.attemptNumber ?? 1,
          duration: Math.round(durationMs / 60000),
          perQuestion,
        },
      };
    });

    // ── Summary stats ──
    const participated = studentRows.filter((r) => r.attempted);
    const graded = participated.filter(
      (r) =>
        r.attempt?.status === ExamAttemptStatus.GRADED ||
        r.attempt?.status === 'GRADED' ||
        (r.attempt?.status === ExamAttemptStatus.SUBMITTED &&
          r.attempt?.score !== null &&
          (r.attempt?.score ?? 0) > 0),
    );
    const percentages = graded.map((r) => r.attempt?.percentage ?? 0);
    const passCount = percentages.filter((p) => p >= exam.passingScore).length;
    const needsGradingCount = participated.filter(
      (r) =>
        r.attempt?.status === ExamAttemptStatus.SUBMITTED ||
        r.attempt?.status === 'SUBMITTED',
    ).length;

    const summary = {
      total: studentRows.length,
      participated: participated.length,
      avgScore:
        percentages.length > 0
          ? Math.round(
              percentages.reduce((a, b) => a + b, 0) / percentages.length,
            )
          : 0,
      passRate:
        graded.length > 0
          ? Math.round((passCount / graded.length) * 100)
          : 0,
      passCount,
      needsGradingCount,
      highestScore: percentages.length > 0 ? Math.max(...percentages) : null,
      lowestScore: percentages.length > 0 ? Math.min(...percentages) : null,
    };

    // ── Score distribution ──
    const distribution = DIST_RANGES.map(({ range, min, max }) => {
      const count = percentages.filter((p) => p >= min && p <= max).length;
      return {
        range,
        count,
        percent:
          percentages.length > 0
            ? Math.round((count / percentages.length) * 100)
            : 0,
      };
    });

    // ── Non-participants ──
    const nonParticipants = studentRows
      .filter((r) => !r.attempted)
      .map((r) => ({ studentId: r.studentId, studentName: r.studentName }));

    // ── Question stats ──
    const questionStats = examQuestions.map((eq) => {
      const q = eq.question;
      const answeredCount = participated.filter((row) =>
        row.attempt?.perQuestion?.some(
          (pq: { questionId: string; answered: boolean }) =>
            pq.questionId === eq.questionId && pq.answered,
        ),
      ).length;

      const correctCount = participated.filter((row) =>
        row.attempt?.perQuestion?.some(
          (pq: { questionId: string; correct: boolean | null }) =>
            pq.questionId === eq.questionId && pq.correct === true,
        ),
      ).length;

      return {
        questionId: eq.questionId,
        questionText: (q?.text ?? 'Sual').slice(0, 80),
        type: q?.type ?? 'MCQ',
        correctPercent:
          answeredCount > 0
            ? Math.round((correctCount / answeredCount) * 100)
            : 0,
        answeredPercent:
          participated.length > 0
            ? Math.round((answeredCount / participated.length) * 100)
            : 0,
        points: eq.points,
      };
    });

    return {
      data: {
        exam: {
          id: exam.id,
          title: exam.title,
          passingScore: exam.passingScore,
          totalPoints: exam.totalPoints,
          questionCount: exam.questionCount,
          version: exam.version,
        },
        assignment: {
          startDate:
            firstAssignment?.startDate?.toISOString() ?? '',
          endDate:
            firstAssignment?.endDate?.toISOString() ?? '',
          classId: classAssignment?.classId ?? '',
          className: cls?.name ?? 'Fərdi təyin',
        },
        summary,
        students: studentRows,
        distribution,
        nonParticipants,
        questionStats,
      },
    };
  }

  // ── Grade attempt ──────────────────────────────────────────────────────────

  async gradeAttempt(
    examId: string,
    studentId: string,
    dto: GradeDto,
    user: User,
  ): Promise<{ data: GradeAttemptResponse; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');

    // If attemptId provided, grade that specific attempt; otherwise grade most recent
    let attempt: ExamAttempt | null;
    if (dto.attemptId) {
      attempt = await this.attemptRepo.findOne({
        where: { id: dto.attemptId, examId, studentId },
      });
    } else {
      attempt = await this.attemptRepo.findOne({
        where: { examId, studentId },
        order: { createdAt: 'DESC' },
      });
    }
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');

    if (dto.score !== undefined) {
      attempt.score = dto.score;
      attempt.percentage =
        exam.totalPoints > 0
          ? Math.round((dto.score / exam.totalPoints) * 100)
          : 0;
    }
    attempt.status = ExamAttemptStatus.GRADED;

    // ── Write per-question earned points back into answers ──
    if (dto.perQuestion?.length) {
      const answers = Array.isArray(attempt.answers)
        ? [...(attempt.answers as unknown as Array<Record<string, unknown>>)]
        : [];
      for (const pq of dto.perQuestion) {
        const idx = answers.findIndex(
          (a) => a.questionId === pq.questionId ||
                 a.questionId === (pq as unknown as Record<string, unknown>).examQuestionId
        );
        const extras: Record<string, unknown> = {
          earned: pq.earned,
          correct: pq.earned > 0,
          isManualOverride: pq.isManualOverride ?? false,
          ...(pq.modelAnswer !== undefined ? { modelAnswer: pq.modelAnswer } : {}),
          ...(pq.feedback !== undefined ? { feedback: pq.feedback } : {}),
        };
        if (idx >= 0) {
          answers[idx] = { ...answers[idx], ...extras };
        } else {
          answers.push({ questionId: pq.questionId, answer: {}, isFlagged: false, ...extras });
        }
      }
      // Raw SQL to bypass TypeORM JSONB dirty-check
      await this.attemptRepo.query(
        `UPDATE exam_attempts SET answers = $1 WHERE id = $2`,
        [JSON.stringify(answers), attempt.id],
      );
    }

    // Handle markAsBest: set this attempt as canonical, clear others
    if (dto.markAsBest) {
      await this.attemptRepo.update({ examId, studentId }, { isCanonical: false });
      attempt.isCanonical = true;
    }

    // Use update() instead of save() to prevent TypeORM from overwriting answers JSONB
    await this.attemptRepo.update(attempt.id, {
      ...(dto.score !== undefined ? { score: attempt.score, percentage: attempt.percentage } : {}),
      status: attempt.status,
      ...(attempt.isCanonical !== undefined ? { isCanonical: attempt.isCanonical } : {}),
    });
    const saved = await this.attemptRepo.findOne({ where: { id: attempt.id } });
    if (!saved) throw new NotFoundException('Cəhd tapılmadı');
    const pct = saved.percentage ?? 0;

    // Notify student of result
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });
    if (student?.userId) {
      void this.notificationService.create({
        userId: student.userId,
        type: NotificationType.EXAM_RESULT,
        title: 'İmtahan nəticəsi',
        message: `"${exam.title}": ${saved.score ?? 0}/${exam.totalPoints} (${pct}%)`,
        metadata: {
          examId: exam.id,
          examTitle: exam.title,
          score: pct,
          attemptId: saved.id,
        },
        actionUrl: '/student/results',
      });
    }

    // Notify teacher if low score
    if (pct < exam.passingScore) {
      void this.notificationService.create({
        userId: user.id,
        type: NotificationType.LOW_SCORE,
        title: 'Aşağı bal xəbərdarlığı',
        message: `${student ? `${student.firstName} ${student.lastName}` : 'Tələbə'} "${exam.title}"-da ${pct}% aldı`,
        metadata: {
          examId: exam.id,
          examTitle: exam.title,
          studentId,
          percentage: pct,
        },
        actionUrl: `/teacher/exams/${exam.id}/results`,
      });
    }

    return {
      data: {
        attemptId: saved.id,
        score: saved.score ?? 0,
        percentage: pct,
        passed: pct >= exam.passingScore,
        status: 'GRADED',
      },
      message: 'Qiymətləndirmə yadda saxlandı',
    };
  }

  // ── Regrade attempt (re-run auto-grading) ────────────────────────────────

  async regradeAttempt(
    examId: string,
    studentId: string,
    user: User,
  ): Promise<{ data: GradeAttemptResponse; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const attempt = await this.attemptRepo.findOne({ where: { examId, studentId } });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');

    const examQuestions = await this.examQuestionRepo.find({
      where: { examId },
      relations: ['question'],
    });

    const answers = Array.isArray(attempt.answers)
      ? (attempt.answers as Array<{ questionId: string; answer: unknown }>)
      : [];

    let totalEarned = 0;
    for (const eq of examQuestions) {
      const q = eq.question;
      const ans = answers.find((a) => a.questionId === eq.questionId);
      if (!q || !ans) continue;

      const ansRec = ans as unknown as Record<string, unknown>;
      const studentAnswer = ansRec.answer ?? ansRec.selectedOptionId ?? ans;
      const qType = (q as unknown as Record<string, unknown>).type as string;
      const correctAnswer = (q as unknown as Record<string, unknown>).correctAnswer;
      const qPoints = eq.points;

      let earned = 0;
      if (qType === 'MCQ' || qType === 'SINGLE_CHOICE') {
        const correctRec = correctAnswer as Record<string, unknown> | null;
        const correctOptionId = correctRec?.correctOptionId ?? correctRec?.optionId ?? correctRec?.selectedOptionId ?? correctAnswer;
        const studentOptionId = typeof studentAnswer === 'object' && studentAnswer !== null
          ? ((studentAnswer as Record<string, unknown>)?.selectedOptionId ?? (studentAnswer as Record<string, unknown>)?.optionId)
          : studentAnswer;
        earned = String(correctOptionId) === String(studentOptionId) ? qPoints : 0;
      } else if (qType === 'TRUE_FALSE') {
        const correctRec = correctAnswer as Record<string, unknown> | null;
        const correctVal = String(correctRec?.correct ?? correctRec?.isTrue ?? correctRec?.value ?? correctAnswer);
        const studentRec = typeof studentAnswer === 'object' && studentAnswer !== null ? (studentAnswer as Record<string, unknown>) : null;
        const studentVal = String(studentRec?.answer ?? studentRec?.value ?? studentAnswer);
        earned = correctVal === studentVal ? qPoints : 0;
      } else if (qType === 'MULTIPLE_CHOICE' || qType === 'MULTI_SELECT') {
        const correctRec = correctAnswer as Record<string, unknown> | null;
        const correctIds = new Set<string>(((correctRec?.correctOptionIds ?? correctRec?.optionIds ?? []) as unknown[]).map(String));
        const studentAnswerRec = typeof studentAnswer === 'object' && studentAnswer !== null ? (studentAnswer as Record<string, unknown>) : {};
        const studentIds = new Set<string>(((studentAnswerRec?.selectedOptionIds ?? studentAnswerRec?.optionIds ?? []) as unknown[]).map(String));
        const isCorrect = correctIds.size === studentIds.size && [...correctIds].every((id) => studentIds.has(id));
        earned = isCorrect ? qPoints : 0;
      } else if (qType === 'FILL_BLANK') {
        const correctRec = correctAnswer as Record<string, unknown> | null;
        const blanks = (correctRec?.blanks ?? []) as Array<{ index: number; answers: string[]; caseSensitive?: boolean }>;
        if (blanks.length > 0) {
          const studentBlanks = (typeof studentAnswer === 'object' && studentAnswer !== null
            ? ((studentAnswer as Record<string, unknown>)?.blanks ?? [])
            : []) as Array<{ index: number; value: string }>;
          const ppb = qPoints / blanks.length;
          let fillEarned = 0;
          for (const blank of blanks) {
            const sb = studentBlanks.find((b) => b.index === blank.index);
            if (sb) {
              const match = blank.caseSensitive
                ? blank.answers.includes(sb.value)
                : blank.answers.some((a) => a.toLowerCase() === (sb.value ?? '').toLowerCase());
              if (match) fillEarned += ppb;
            }
          }
          earned = Math.round(fillEarned);
        }
      }
      totalEarned += earned;
    }

    attempt.score = Math.round(totalEarned);
    attempt.percentage = exam.totalPoints > 0 ? Math.round((totalEarned / exam.totalPoints) * 100) : 0;
    attempt.status = ExamAttemptStatus.GRADED;
    const saved = await this.attemptRepo.save(attempt);
    const pct = saved.percentage ?? 0;

    return {
      data: {
        attemptId: saved.id,
        score: saved.score ?? 0,
        percentage: pct,
        passed: pct >= exam.passingScore,
        status: 'GRADED',
      },
      message: 'Yenidən qiymətləndirmə tamamlandı',
    };
  }

  // ── Proctor report ─────────────────────────────────────────────────────────

  async getProctorReport(
    examId: string,
    user: User,
  ): Promise<{ data: ExamActivityLog[] }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const attempts = await this.attemptRepo.find({ where: { examId } });
    if (attempts.length === 0) return { data: [] };

    const latestByStudent = new Map<string, ExamAttempt>();
    for (const a of attempts) {
      const existing = latestByStudent.get(a.studentId);
      if (!existing || new Date(a.startedAt) > new Date(existing.startedAt)) {
        latestByStudent.set(a.studentId, a);
      }
    }
    const uniqueAttempts = [...latestByStudent.values()];

    const studentIds = [
      ...new Set(uniqueAttempts.map((attempt) => attempt.studentId)),
    ];
    const students = await this.studentRepo.find({
      where: { id: In(studentIds) },
    });
    const studentMap = new Map(
      students.map((student) => [student.id, student]),
    );

    const data: ExamActivityLog[] = uniqueAttempts.map((attempt) => {
      const student = studentMap.get(attempt.studentId);
      const rawLog = attempt.activityLog as { events?: ProctorEvent[] } | null;
      const events: ProctorEvent[] = rawLog?.events ?? [];

      const flagCount = events.filter(
        (event) => event.severity === 'high' || event.severity === 'critical',
      ).length;
      const tabSwitchCount = events.filter(
        (event) => event.type === 'TAB_SWITCH',
      ).length;
      const copyAttemptCount = events.filter(
        (event) =>
          event.type === 'COPY_ATTEMPT' || event.type === 'CUT_ATTEMPT',
      ).length;

      const suspiciousBehaviors: string[] = [];
      if (tabSwitchCount > 0)
        suspiciousBehaviors.push(`${tabSwitchCount} dəfə tab keçidi`);
      if (copyAttemptCount > 0)
        suspiciousBehaviors.push(`${copyAttemptCount} dəfə kopyalama cəhdi`);
      if (events.some((event) => event.type === 'DEVTOOLS_OPEN'))
        suspiciousBehaviors.push('DevTools açılması');
      if (events.some((event) => event.type === 'FULLSCREEN_EXIT'))
        suspiciousBehaviors.push('Tam ekrandan çıxış');
      if (events.some((event) => event.type === 'RAPID_ANSWERS'))
        suspiciousBehaviors.push('Sürətli cavablar');

      return {
        examId: attempt.examId,
        studentId: attempt.studentId,
        studentName: student
          ? `${student.firstName} ${student.lastName}`
          : 'Tələbə',
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString(),
        events,
        integrityScore: attempt.integrityScore ?? 100,
        flagCount,
        tabSwitchCount,
        copyAttemptCount,
        suspiciousBehaviors,
      };
    });

    return { data };
  }

  async getStudentProctorReport(
    examId: string,
    studentId: string,
    user: User,
  ): Promise<{ data: ExamActivityLog | null }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const attempt = await this.attemptRepo.findOne({
      where: { examId, studentId },
    });
    if (!attempt) return { data: null };

    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });
    const rawLog2 = attempt.activityLog as { events?: ProctorEvent[] } | null;
    const events: ProctorEvent[] = rawLog2?.events ?? [];
    const flagCount = events.filter(
      (event) => event.severity === 'high' || event.severity === 'critical',
    ).length;
    const tabSwitchCount = events.filter(
      (event) => event.type === 'TAB_SWITCH',
    ).length;
    const copyAttemptCount = events.filter(
      (event) =>
        event.type === 'COPY_ATTEMPT' || event.type === 'CUT_ATTEMPT',
    ).length;

    const suspiciousBehaviors: string[] = [];
    if (tabSwitchCount > 0)
      suspiciousBehaviors.push(`${tabSwitchCount} dəfə tab keçidi`);
    if (copyAttemptCount > 0)
      suspiciousBehaviors.push(`${copyAttemptCount} dəfə kopyalama cəhdi`);
    if (events.some((event) => event.type === 'DEVTOOLS_OPEN'))
      suspiciousBehaviors.push('DevTools açılması');
    if (events.some((event) => event.type === 'FULLSCREEN_EXIT'))
      suspiciousBehaviors.push('Tam ekrandan çıxış');
    if (events.some((event) => event.type === 'RAPID_ANSWERS'))
      suspiciousBehaviors.push('Sürətli cavablar');

    return {
      data: {
        examId: attempt.examId,
        studentId: attempt.studentId,
        studentName: student
          ? `${student.firstName} ${student.lastName}`
          : 'Tələbə',
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString(),
        events,
        integrityScore: attempt.integrityScore ?? 100,
        flagCount,
        tabSwitchCount,
        copyAttemptCount,
        suspiciousBehaviors,
      },
    };
  }

  // ── Retry ──────────────────────────────────────────────────────────────────

  private toRetryPermission(retry: ExamRetry): ExamRetryPermission {
    return {
      id: retry.id,
      examId: retry.examId,
      studentId: retry.studentId,
      studentName: retry.studentName ?? '',
      grantedBy: retry.grantedBy,
      grantedByName: retry.grantedByName ?? '',
      grantedAt: retry.createdAt.toISOString(),
      retryType: retry.retryType,
      customTimeLimit: retry.customTimeLimit,
      previousResultAction: retry.previousResultAction,
      reason: retry.reason,
      reasonText: retry.reasonText,
      teacherNote: retry.teacherNote,
      deadline: retry.deadline.toISOString(),
      status: retry.status,
      usedAt: retry.usedAt?.toISOString() ?? null,
      newAttemptId: retry.newAttemptId,
    };
  }

  async grantRetry(
    examId: string,
    dto: GrantRetryDto,
    user: User,
  ): Promise<{ data: ExamRetryPermission[]; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const grantedByName = `${user.firstName} ${user.lastName}`;
    const studentEntities =
      dto.studentIds.length > 0
        ? await this.studentRepo.find({ where: { id: In(dto.studentIds) } })
        : [];
    const studentMap = new Map(
      studentEntities.map((student) => [student.id, student]),
    );

    const retries = dto.studentIds.map((studentId) => {
      const student = studentMap.get(studentId);
      return this.retryRepo.create({
        examId,
        studentId,
        studentName: student
          ? `${student.firstName} ${student.lastName}`
          : 'Tələbə',
        grantedBy: user.id,
        grantedByName,
        retryType: (dto.retryType?.toUpperCase().replace('-', '_') ?? 'SAME_VERSION') as RetryType,
        previousResultAction: dto.previousResultAction ?? 'keep',
        reason: dto.reason ?? null,
        reasonText: dto.reasonText ?? null,
        teacherNote: dto.teacherNote ?? dto.note ?? null,
        customTimeLimit: dto.customTimeLimit ?? null,
        deadline: new Date(dto.deadline),
        status: 'granted',
        usedAt: null,
        newAttemptId: null,
      });
    });

    const saved = await this.retryRepo.save(retries);
    return {
      data: saved.map((retry) => this.toRetryPermission(retry)),
      message: `${saved.length} tələbəyə yenidən cəhd icazəsi verildi`,
    };
  }

  async getRetries(
    examId: string,
    user: User,
  ): Promise<{ data: ExamRetryPermission[] }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);
    const rows = await this.retryRepo.find({
      where: { examId },
      order: { createdAt: 'DESC' },
    });
    return { data: rows.map((retry) => this.toRetryPermission(retry)) };
  }

  async revokeRetry(
    examId: string,
    retryId: string,
    _user?: User,
  ): Promise<{ data: { revoked: boolean }; message: string }> {
    const retry = await this.retryRepo.findOne({
      where: { id: retryId, examId },
    });
    if (!retry) throw new NotFoundException('Yenidən cəhd tapılmadı');
    retry.status = 'expired';
    await this.retryRepo.save(retry);
    return { data: { revoked: true }, message: 'Yenidən cəhd ləğv edildi' };
  }

  // ── One-time fix: GRADED attempts with score=0 → recalculate from answers ──

  async fixZeroScoreGraded(): Promise<{ data: { fixed: number } }> {
    const attempts = await this.attemptRepo.find({
      where: { status: ExamAttemptStatus.GRADED },
    });
    const zeroAttempts = attempts.filter(
      (a) => a.score === 0 || a.score === null,
    );

    let fixed = 0;
    for (const attempt of zeroAttempts) {
      const answers = Array.isArray(attempt.answers)
        ? (attempt.answers as Array<{ earned?: number }>)
        : [];
      const totalEarned = answers.reduce(
        (sum, a) => sum + (a.earned ?? 0),
        0,
      );

      if (totalEarned > 0) {
        const exam = await this.examRepo.findOne({
          where: { id: attempt.examId },
        });
        await this.attemptRepo.update(attempt.id, {
          score: totalEarned,
          percentage:
            exam && exam.totalPoints > 0
              ? Math.round((totalEarned / exam.totalPoints) * 100)
              : 0,
        });
        fixed++;
      }
    }

    return { data: { fixed } };
  }

  // ── One-time fix: SUBMITTED+scored → GRADED ────────────────────────────────

  async fixSubmittedWithScore(): Promise<{ data: { fixed: number } }> {
    const result = await this.attemptRepo
      .createQueryBuilder()
      .update()
      .set({ status: ExamAttemptStatus.GRADED })
      .where('status = :submitted', { submitted: ExamAttemptStatus.SUBMITTED })
      .andWhere('score IS NOT NULL')
      .andWhere('score > 0')
      .execute();

    return { data: { fixed: result.affected ?? 0 } };
  }

  // ── Set canonical attempt ────────────────────────────────────────────────────

  async setCanonical(examId: string, attemptId: string, user: User) {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    const attempt = await this.attemptRepo.findOne({ where: { id: attemptId, examId } });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');

    await this.attemptRepo.update({ examId, studentId: attempt.studentId }, { isCanonical: false });
    await this.attemptRepo.update(attemptId, { isCanonical: true });

    return { data: { success: true } };
  }

  // ── Access guard ────────────────────────────────────────────────────────────

  // POST /exams/:id/remind
  async sendReminder(
    examId: string,
    user: User,
  ): Promise<{ data: { sent: number }; message: string }> {
    const exam = await this.examRepo.findOne({ where: { id: examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');
    this.checkAccess(exam, user);

    // Find all assigned students
    const assignments = await this.assignmentRepo.find({
      where: { examId },
    });
    if (assignments.length === 0) {
      return { data: { sent: 0 }, message: 'Heç bir tələbə tapşırılmayıb' };
    }

    // Gather student IDs from class and direct assignments
    const allStudentIds = new Set<string>();
    const allClassIds = [
      ...new Set(
        assignments.flatMap((a) =>
          a.classId ? [a.classId] : [],
        ),
      ),
    ];
    if (allClassIds.length > 0) {
      const classStudents = await this.studentRepo.find({
        where: { classId: In(allClassIds) },
      });
      for (const s of classStudents) allStudentIds.add(s.id);
    }
    const directIds = assignments.flatMap((a) =>
      a.studentId ? [a.studentId] : [],
    );
    for (const sid of directIds) allStudentIds.add(sid);

    if (allStudentIds.size === 0) {
      return { data: { sent: 0 }, message: 'Heç bir tələbə tapılmadı' };
    }

    // Exclude students who already have a submitted/graded attempt
    const submittedAttempts = await this.attemptRepo.find({
      where: {
        examId,
        status: In([ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.GRADED]),
      },
    });
    const submittedStudentIds = new Set(
      submittedAttempts.map((a) => a.studentId),
    );

    const targetIds = [...allStudentIds].filter(
      (sid) => !submittedStudentIds.has(sid),
    );

    if (targetIds.length === 0) {
      return {
        data: { sent: 0 },
        message: 'Bütün tələbələr imtahanı artıq tamamlayıb',
      };
    }

    const students = await this.studentRepo.find({
      where: { id: In(targetIds) },
    });

    const endDate = assignments[0]?.endDate;
    const deadlineLabel = endDate
      ? new Date(endDate).toLocaleDateString('az-AZ')
      : null;

    let sent = 0;
    for (const student of students) {
      if (!student.userId) continue;
      void this.notificationService.create({
        userId: student.userId,
        type: NotificationType.EXAM_DEADLINE,
        title: 'İmtahan xatırlatması',
        message: `"${exam.title}" imtahanını verməyi unutmayın${deadlineLabel ? `. Son tarix: ${deadlineLabel}` : ''}`,
        metadata: { examId, examTitle: exam.title },
        actionUrl: `/student/exams`,
      });
      sent++;
    }

    return {
      data: { sent },
      message: `${sent} tələbəyə xatırlatma göndərildi`,
    };
  }

  private checkAccess(exam: Exam, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (
      user.role === Role.COURSE &&
      exam.organizationId !== user.organizationId
    )
      throw new ForbiddenException('Bu imtahana icazəniz yoxdur');
    if (user.role === Role.TEACHER && exam.teacherId !== user.id)
      throw new ForbiddenException('Bu imtahana icazəniz yoxdur');
  }
}
