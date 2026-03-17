import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClassEntity } from './entities/class.entity';
import { Student } from '../student/entities/student.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { StudentClassHistory } from '../student/entities/student-class-history.entity';
import { User } from '../../users/user.entity';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { ClassFilterDto } from './dto/class-filter.dto';
import {
  AddStudentsDto,
  ChangeTeacherDto,
  ScheduleSlotDto,
} from './dto/class-student.dto';
import { TimetableEntry } from '../timetable/entities/timetable-entry.entity';
import { Role, ExamAttemptStatus } from '../../shared/types/enums';
import { PaginationMeta } from '../../shared/types/pagination';

@Injectable()
export class ClassService {
  constructor(
    @InjectRepository(ClassEntity)
    private classRepo: Repository<ClassEntity>,

    @InjectRepository(Student)
    private studentRepo: Repository<Student>,

    @InjectRepository(ExamAssignment)
    private examAssignmentRepo: Repository<ExamAssignment>,

    @InjectRepository(ExamAttempt)
    private examAttemptRepo: Repository<ExamAttempt>,

    @InjectRepository(Exam)
    private examRepo: Repository<Exam>,

    @InjectRepository(User)
    private userRepo: Repository<User>,

    @InjectRepository(Homework)
    private hwRepo: Repository<Homework>,

    @InjectRepository(HomeworkAssignment)
    private hwAssignmentRepo: Repository<HomeworkAssignment>,

    @InjectRepository(HomeworkSubmission)
    private hwSubRepo: Repository<HomeworkSubmission>,

    @InjectRepository(SyllabusSection)
    private syllabusRepo: Repository<SyllabusSection>,

    @InjectRepository(TimetableEntry)
    private timetableEntryRepo: Repository<TimetableEntry>,

    @InjectRepository(StudentClassHistory)
    private classHistoryRepo: Repository<StudentClassHistory>,
  ) {}

  async findAll(
    user: User,
    filter: ClassFilterDto,
  ): Promise<{
    data: (ClassEntity & { studentCount: number })[];
    meta: PaginationMeta;
  }> {
    // One-time fix: repair rows where teacher_id was saved as empty string
    if (user.role === Role.TEACHER) {
      await this.classRepo
        .createQueryBuilder()
        .update(ClassEntity)
        .set({ teacherId: user.id, teacherName: `${user.firstName} ${user.lastName}` })
        .where("teacher_id = :empty AND organization_id IS NULL", { empty: '' })
        .execute()
        .catch(() => {});
    }

    const qb = this.classRepo.createQueryBuilder('c');

    switch (user.role) {
      case Role.SUPER_ADMIN:
        break;
      case Role.COURSE:
        qb.andWhere('c.organization_id = :orgId', {
          orgId: user.organizationId,
        });
        break;
      case Role.TEACHER:
        qb.andWhere('c.teacher_id = :teacherId', { teacherId: user.id });
        break;
      default:
        qb.andWhere('1=0');
    }

    if (filter.status) {
      qb.andWhere('c.status = :status', { status: filter.status });
    }
    if (filter.subject) {
      qb.andWhere('c.subject ILIKE :subject', {
        subject: `%${filter.subject}%`,
      });
    }
    if (filter.search) {
      qb.andWhere('(c.name ILIKE :search OR c.subject ILIKE :search)', {
        search: `%${filter.search}%`,
      });
    }

    const sortByMap: Record<string, string> = {
      createdAt: 'c.created_at',
      updatedAt: 'c.updated_at',
      name: 'c.name',
      subject: 'c.subject',
      status: 'c.status',
      capacity: 'c.capacity',
    };
    const sortByCol = sortByMap[filter.sortBy ?? 'createdAt'] ?? 'c.created_at';
    const sortOrder =
      filter.sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy(sortByCol, sortOrder);

    const page = filter.page ?? 1;
    const perPage = filter.limit ?? filter.perPage ?? 20;
    const total = await qb.getCount();
    const totalPages = Math.ceil(total / perPage);

    qb.skip((page - 1) * perPage).take(perPage);
    const data = await qb.getMany();

    let enriched: (ClassEntity & { studentCount: number })[];

    if (data.length === 0) {
      enriched = [];
    } else {
      const studentCounts = await this.studentRepo
        .createQueryBuilder('s')
        .select('s.class_id', 'classId')
        .addSelect('COUNT(*)', 'count')
        .where('s.class_id IN (:...ids)', { ids: data.map((c) => c.id) })
        .groupBy('s.class_id')
        .getRawMany<{ classId: string; count: string }>();

      const countMap: Record<string, number> = Object.fromEntries(
        studentCounts.map((r) => [r.classId, parseInt(r.count, 10)]),
      );

      enriched = data.map((c) => ({ ...c, studentCount: countMap[c.id] ?? 0 }));
    }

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

  async findOne(
    id: string,
    user: User,
  ): Promise<{
    data: ClassEntity & {
      students: Student[];
      studentCount: number;
      scheduleSlots: ClassEntity['schedule'];
      avgScore: number;
      programCompletion: number;
      isActive: boolean;
    };
  }> {
    const cls = await this.classRepo.findOne({ where: { id } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const students = await this.studentRepo.find({ where: { classId: id } });
    const studentIds = students.map((s) => s.id);

    // Lightweight avgScore from exam attempts
    let avgScore = 0;
    if (studentIds.length > 0) {
      const assignments = await this.examAssignmentRepo.find({ where: { classId: id } });
      const examIds = assignments.map((a) => a.examId);
      if (examIds.length > 0) {
        const exams = await this.examRepo.findByIds(examIds);
        const examMap: Record<string, Exam> = Object.fromEntries(exams.map((e) => [e.id, e]));
        const attempts = await this.examAttemptRepo
          .createQueryBuilder('at')
          .where('at.exam_id IN (:...examIds)', { examIds })
          .andWhere('at.student_id IN (:...studentIds)', { studentIds })
          .andWhere('at.status IN (:...statuses)', {
            statuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.GRADED],
          })
          .getMany();
        const pcts = attempts
          .map((a) => {
            const exam = examMap[a.examId];
            return exam && exam.totalPoints > 0 ? ((a.score ?? 0) / exam.totalPoints) * 100 : null;
          })
          .filter((p): p is number => p !== null);
        if (pcts.length > 0) {
          avgScore = Math.round(pcts.reduce((s, v) => s + v, 0) / pcts.length);
        }
      }
    }

    // Lightweight programCompletion from syllabus sections
    const allSections = await this.syllabusRepo.find({ where: { classId: id } });
    const programCompletion = allSections.length > 0
      ? Math.round((allSections.filter((s) => s.status === 'completed').length / allSections.length) * 100)
      : 0;

    return {
      data: {
        ...cls,
        students,
        studentCount: students.length,
        scheduleSlots: cls.schedule,
        avgScore,
        programCompletion,
        isActive: cls.status === 'ACTIVE',
      },
    };
  }

  private fixDayOfWeek(dow: number): number {
    // Frontend sends 0-based (0=Mon…5=Sat), timetable expects 1-based (1=Mon…6=Sat)
    return dow + 1;
  }

  private async checkScheduleConflicts(
    teacherId: string,
    slots: Array<{ dayOfWeek: number; startTime: string; endTime: string }>,
    excludeClassId?: string,
  ): Promise<void> {
    if (slots.length === 0) return;

    const qb = this.timetableEntryRepo
      .createQueryBuilder('e')
      .where('e.teacher_id = :teacherId', { teacherId })
      .andWhere('e.is_active = true')
      .andWhere('e.is_recurring = true');

    if (excludeClassId) {
      qb.andWhere('e.class_id != :excludeClassId', { excludeClassId });
    }

    const existingEntries = await qb.getMany();

    const DAY_NAMES: Record<number, string> = {
      1: 'Bazar ertəsi', 2: 'Çərşənbə axşamı', 3: 'Çərşənbə',
      4: 'Cümə axşamı', 5: 'Cümə', 6: 'Şənbə',
    };

    for (const slot of slots) {
      // Check against other slots in the same submission
      for (const other of slots) {
        if (slot === other) continue;
        if (slot.dayOfWeek !== other.dayOfWeek) continue;
        if (slot.startTime < other.endTime && slot.endTime > other.startTime) {
          const dayName = DAY_NAMES[slot.dayOfWeek] ?? `Gün ${slot.dayOfWeek}`;
          throw new BadRequestException(
            `Cədvəl konflikti: ${dayName} günü ${slot.startTime}-${slot.endTime} və ${other.startTime}-${other.endTime} vaxtları üst-üstə düşür`,
          );
        }
      }

      // Check against existing timetable entries
      for (const existing of existingEntries) {
        if (existing.dayOfWeek !== slot.dayOfWeek) continue;
        if (slot.startTime < existing.endTime && slot.endTime > existing.startTime) {
          const dayName = DAY_NAMES[slot.dayOfWeek] ?? `Gün ${slot.dayOfWeek}`;
          throw new BadRequestException(
            `Cədvəl konflikti: ${dayName} ${slot.startTime}-${slot.endTime} vaxtında artıq "${existing.className}" sinifi üçün dərs var (${existing.startTime}-${existing.endTime})`,
          );
        }
      }
    }
  }

  private async createTimetableEntries(
    cls: ClassEntity,
    slots: Array<{ dayOfWeek: number; startTime: string; endTime: string; room?: string | null }>,
  ) {
    for (const slot of slots) {
      await this.timetableEntryRepo.save(
        this.timetableEntryRepo.create({
          classId: cls.id,
          className: cls.name,
          subject: cls.subject ?? '',
          teacherId: cls.teacherId,
          teacherName: cls.teacherName,
          organizationId: cls.organizationId ?? null,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: slot.room ?? null,
          color: cls.color ?? '#0078d4',
          isRecurring: true,
          isExtra: false,
          isActive: true,
          date: null,
          overrides: [],
        }),
      );
    }
  }

  async create(
    dto: CreateClassDto,
    user: User,
  ): Promise<{ data: ClassEntity; message: string }> {
    const { scheduleSlots, teacherId: dtoTeacherId, ...rest } = dto;

    const resolvedTeacherId =
      dtoTeacherId && dtoTeacherId.trim() !== '' ? dtoTeacherId : user.id;
    let resolvedTeacherName = `${user.firstName} ${user.lastName}`;
    if (resolvedTeacherId !== user.id) {
      const teacher = await this.userRepo.findOne({
        where: { id: resolvedTeacherId, role: Role.TEACHER },
      });
      if (teacher) resolvedTeacherName = `${teacher.firstName} ${teacher.lastName}`;
    }

    const fixedSlots = (scheduleSlots ?? []).map((s) => ({
      ...s,
      dayOfWeek: this.fixDayOfWeek(s.dayOfWeek),
      room: s.room ?? null,
    }));

    await this.checkScheduleConflicts(resolvedTeacherId, fixedSlots);

    const cls = this.classRepo.create({
      ...rest,
      schedule: fixedSlots,
      teacherId: resolvedTeacherId,
      teacherName: resolvedTeacherName,
      organizationId: user.organizationId ?? null,
    });
    const saved = await this.classRepo.save(cls);

    if (fixedSlots.length > 0) {
      await this.createTimetableEntries(saved, fixedSlots);
    }

    return { data: saved, message: 'Sinif yaradıldı' };
  }

  async update(
    id: string,
    dto: UpdateClassDto,
    user: User,
  ): Promise<{ data: ClassEntity; message: string }> {
    const cls = await this.classRepo.findOne({ where: { id } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const { scheduleSlots, teacherId: updateTeacherId, ...rest } = dto;
    Object.assign(cls, rest);

    if (updateTeacherId && updateTeacherId.trim() !== '') {
      const teacher = await this.userRepo.findOne({
        where: { id: updateTeacherId, role: Role.TEACHER },
      });
      if (teacher) {
        cls.teacherId = teacher.id;
        cls.teacherName = `${teacher.firstName} ${teacher.lastName}`;
      }
    }

    if (scheduleSlots !== undefined) {
      const fixedSlots = scheduleSlots.map((s) => ({
        ...s,
        dayOfWeek: this.fixDayOfWeek(s.dayOfWeek),
        room: s.room ?? null,
      }));

      await this.checkScheduleConflicts(cls.teacherId, fixedSlots, id);

      cls.schedule = fixedSlots;

      // Deactivate existing recurring entries, then create new ones
      await this.timetableEntryRepo
        .createQueryBuilder()
        .update(TimetableEntry)
        .set({ isActive: false })
        .where('class_id = :id AND is_recurring = true', { id })
        .execute();

      if (fixedSlots.length > 0) {
        await this.createTimetableEntries(cls, fixedSlots);
      }
    }

    const saved = await this.classRepo.save(cls);
    return { data: saved, message: 'Sinif yeniləndi' };
  }

  async migrateScheduleToTimetable(): Promise<{ data: { migrated: number } }> {
    const classes = await this.classRepo.find();
    let migrated = 0;

    for (const cls of classes) {
      const slots = cls.schedule as Array<{ dayOfWeek: number; startTime: string; endTime: string; room?: string | null }> | null;
      if (!slots || slots.length === 0) continue;

      const existingCount = await this.timetableEntryRepo.count({
        where: { classId: cls.id, isActive: true },
      });
      if (existingCount > 0) continue;

      const fixedSlots = slots.map((s) => ({
        ...s,
        dayOfWeek: this.fixDayOfWeek(s.dayOfWeek),
        room: s.room ?? null,
      }));
      await this.createTimetableEntries(cls, fixedSlots);
      migrated += fixedSlots.length;
    }

    return { data: { migrated } };
  }

  async remove(
    id: string,
    user: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const cls = await this.classRepo.findOne({ where: { id } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);
    await this.classRepo.remove(cls);
    return { data: { deleted: true }, message: 'Sinif silindi' };
  }

  // ── Student management ──────────────────────────────────────────────────────

  async addStudents(
    classId: string,
    dto: AddStudentsDto,
    user: User,
  ): Promise<{ data: null; message: string }> {
    let ids: string[];
    if (dto.studentIds && dto.studentIds.length > 0) {
      ids = dto.studentIds;
    } else if (dto.studentId) {
      ids = [dto.studentId];
    } else {
      throw new BadRequestException('studentId və ya studentIds tələb olunur');
    }

    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"

    const students = await this.studentRepo.findByIds(ids);
    for (const student of students) {
      // Close previous class history entry if switching classes
      if (student.classId && student.classId !== classId) {
        await this.classHistoryRepo.update(
          { studentId: student.id, classId: student.classId, endDate: undefined as unknown as Date },
          { endDate: new Date(today) },
        );
      }
      student.classId = classId;
      student.className = cls.name;
      student.classEnrolledAt = today;
    }
    await this.studentRepo.save(students);

    // Write class history records
    const teacherName = cls.teacherName ?? null;
    const historyRecords = students.map((s) =>
      this.classHistoryRepo.create({
        studentId: s.id,
        classId,
        className: cls.name,
        teacherName,
        startDate: new Date(today),
        endDate: null,
      }),
    );
    await this.classHistoryRepo.save(historyRecords);

    return { data: null, message: `${students.length} tələbə əlavə edildi` };
  }

  async removeStudent(
    classId: string,
    studentId: string,
    user: User,
  ): Promise<{ data: null; message: string }> {
    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const student = await this.studentRepo.findOne({
      where: { id: studentId, classId },
    });
    if (!student) throw new NotFoundException('Tələbə bu sinifdə tapılmadı');

    const leaveDate = new Date().toISOString().slice(0, 10);

    // Close history entry
    await this.classHistoryRepo.update(
      { studentId, classId, endDate: undefined as unknown as Date },
      { endDate: new Date(leaveDate) },
    );

    student.classId = null;
    student.className = null;
    student.classEnrolledAt = null;
    await this.studentRepo.save(student);

    return { data: null, message: 'Tələbə sinifdən çıxarıldı' };
  }

  async getAvailableStudents(
    classId: string,
    search: string | undefined,
    user: User,
  ): Promise<{ data: Student[] }> {
    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const qb = this.studentRepo
      .createQueryBuilder('s')
      .where('(s.class_id IS NULL OR s.class_id != :classId)', { classId });

    switch (user.role) {
      case Role.TEACHER:
        qb.andWhere('s.teacher_id = :teacherId', { teacherId: user.id });
        break;
      case Role.COURSE:
        qb.andWhere('s.organization_id = :orgId', {
          orgId: user.organizationId,
        });
        break;
      case Role.SUPER_ADMIN:
        break;
      default:
        qb.andWhere('1=0');
    }

    if (search) {
      qb.andWhere(
        '(s.first_name ILIKE :q OR s.last_name ILIKE :q OR s.email ILIKE :q)',
        { q: `%${search}%` },
      );
    }

    const students = await qb.getMany();
    return { data: students };
  }

  // ── Schedule ────────────────────────────────────────────────────────────────

  async updateSchedule(
    classId: string,
    dto: ScheduleSlotDto[],
    user: User,
  ): Promise<{ data: ClassEntity; message: string }> {
    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const newSchedule = dto.map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room ?? null,
    }));
    cls.schedule = newSchedule;

    const saved = await this.classRepo.save(cls);

    // Sync timetable_entries: deactivate old, create new
    await this.timetableEntryRepo
      .createQueryBuilder()
      .update(TimetableEntry)
      .set({ isActive: false })
      .where('class_id = :classId AND is_recurring = true', { classId })
      .execute();

    if (newSchedule.length > 0) {
      await this.createTimetableEntries(saved, newSchedule);
    }

    return { data: saved, message: 'Cədvəl yeniləndi' };
  }

  // ── Teacher change ──────────────────────────────────────────────────────────

  async changeTeacher(
    classId: string,
    dto: ChangeTeacherDto,
    user: User,
  ): Promise<{ data: ClassEntity; message: string }> {
    if (user.role !== Role.SUPER_ADMIN && user.role !== Role.COURSE) {
      throw new ForbiddenException('Bu əməliyyat üçün icazəniz yoxdur');
    }

    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const teacher = await this.userRepo.findOne({
      where: { id: dto.teacherId, role: Role.TEACHER },
    });
    if (!teacher) throw new NotFoundException('Müəllim tapılmadı');

    cls.teacherId = teacher.id;
    cls.teacherName = `${teacher.firstName} ${teacher.lastName}`;
    const saved = await this.classRepo.save(cls);

    return { data: saved, message: 'Müəllim dəyişdirildi' };
  }

  // ── Homework ─────────────────────────────────────────────────────────────────

  async getHomework(
    classId: string,
    user: User,
  ): Promise<{ data: unknown[] }> {
    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const assignments = await this.hwAssignmentRepo
      .createQueryBuilder('a')
      .where(':classId = ANY(a.class_ids)', { classId })
      .orderBy('a.due_date', 'ASC')
      .getMany();

    const homeworkIds = assignments.map((a) => a.homeworkId);
    const homework = homeworkIds.length > 0
      ? await this.hwRepo.findByIds(homeworkIds)
      : [];

    // Build a map from homeworkId to assignment for dueDate lookup
    const assignmentMap = new Map(assignments.map((a) => [a.homeworkId, a]));

    const students = await this.studentRepo.find({ where: { classId } });
    const studentIds = students.map((s) => s.id);

    const enriched = await Promise.all(
      homework.map(async (hw) => {
        const submissions = studentIds.length > 0
          ? await this.hwSubRepo
              .createQueryBuilder('sub')
              .where('sub.homework_id = :hwId', { hwId: hw.id })
              .andWhere('sub.student_id IN (:...studentIds)', { studentIds })
              .getMany()
          : [];

        const submittedIds = new Set(submissions.map((s) => s.studentId));
        const notSubmittedStudents = students
          .filter((s) => !submittedIds.has(s.id))
          .map((s) => `${s.firstName} ${s.lastName}`);

        const graded = submissions.filter((s) => s.score !== null);
        const scores = graded.map((s) => s.score as number);
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
        const highestScore = scores.length > 0 ? Math.max(...scores) : null;
        const lowestScore = scores.length > 0 ? Math.min(...scores) : null;
        const lateCount = submissions.filter((s) => s.isLate).length;

        const studentSubmissions = students.map((s) => {
          const sub = submissions.find((sub) => sub.studentId === s.id);
          const derivedStatus = !sub
            ? 'NOT_SUBMITTED'
            : sub.score !== null
              ? 'GRADED'
              : sub.isLate
                ? 'LATE'
                : 'SUBMITTED';
          return {
            studentName: `${s.firstName} ${s.lastName}`,
            submitted: !!sub,
            status: derivedStatus,
            score: sub?.score ?? null,
            maxScore: hw.maxScore,
            isLate: sub?.isLate ?? false,
          };
        });

        const assignment = assignmentMap.get(hw.id);
        return {
          ...hw,
          dueDate: assignment?.dueDate ?? null,
          assignedDate: assignment?.assignedDate ?? null,
          totalCount: studentIds.length,
          submittedCount: submissions.length,
          gradedCount: graded.length,
          notSubmittedStudents,
          avgScore,
          highestScore,
          lowestScore,
          lateCount,
          studentSubmissions,
        };
      }),
    );

    return { data: enriched };
  }

  // ── Exams ───────────────────────────────────────────────────────────────────

  async getClassExams(
    classId: string,
    user: User,
  ): Promise<{ data: unknown[] }> {
    const cls = await this.classRepo.findOne({ where: { id: classId } });
    if (!cls) throw new NotFoundException('Sinif tapılmadı');
    this.checkAccess(cls, user);

    const assignments = await this.examAssignmentRepo.find({ where: { classId } });
    const students = await this.studentRepo.find({ where: { classId } });
    const totalStudentCount = students.length;
    const studentIds = students.map((s) => s.id);
    const studentNameMap: Record<string, string> = Object.fromEntries(
      students.map((s) => [s.id, `${s.firstName} ${s.lastName}`]),
    );

    const now = new Date();

    const result = await Promise.all(
      assignments.map(async (a) => {
        const exam = await this.examRepo.findOne({ where: { id: a.examId } });
        if (!exam) return null;

        const attempts = await this.examAttemptRepo
          .createQueryBuilder('at')
          .where('at.exam_id = :examId', { examId: a.examId })
          .andWhere(studentIds.length > 0 ? 'at.student_id IN (:...studentIds)' : '1=0', { studentIds })
          .andWhere('at.status IN (:...statuses)', {
            statuses: [ExamAttemptStatus.SUBMITTED, ExamAttemptStatus.GRADED],
          })
          .getMany();

        // Participation stats
        const participatedStudentIds = new Set(attempts.map((at) => at.studentId));
        const participatedCount = participatedStudentIds.size;
        const notParticipatedStudents = students
          .filter((s) => !participatedStudentIds.has(s.id))
          .map((s) => `${s.firstName} ${s.lastName}`);

        // Score stats
        const pcts = attempts.map((at) =>
          exam.totalPoints > 0 ? Math.round(((at.score ?? 0) / exam.totalPoints) * 100) : 0,
        );
        const avgScore = pcts.length > 0 ? Math.round(pcts.reduce((s, v) => s + v, 0) / pcts.length) : 0;
        const passRate = pcts.length > 0
          ? Math.round((pcts.filter((p) => p >= exam.passingScore).length / pcts.length) * 100)
          : 0;

        let highestScore = 0;
        let highestScoreStudentName = '';
        for (const at of attempts) {
          const pct = exam.totalPoints > 0 ? Math.round(((at.score ?? 0) / exam.totalPoints) * 100) : 0;
          if (pct > highestScore) {
            highestScore = pct;
            highestScoreStudentName = studentNameMap[at.studentId] ?? '';
          }
        }

        // Per-student results
        const studentResults = students.map((s) => {
          const attempt = attempts.find((at) => at.studentId === s.id);
          if (!attempt) {
            return { studentName: `${s.firstName} ${s.lastName}`, score: 0, percentage: 0, passed: false, duration: 0, submittedAt: '', participated: false };
          }
          const pct = exam.totalPoints > 0 ? Math.round(((attempt.score ?? 0) / exam.totalPoints) * 100) : 0;
          const durationMs = attempt.submittedAt && attempt.startedAt
            ? new Date(attempt.submittedAt).getTime() - new Date(attempt.startedAt).getTime()
            : 0;
          return {
            studentName: `${s.firstName} ${s.lastName}`,
            score: attempt.score ?? 0,
            percentage: pct,
            passed: pct >= exam.passingScore,
            duration: Math.round(durationMs / 60000),
            submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : '',
            participated: true,
          };
        });

        // Status
        const startDate = new Date(a.startDate);
        const endDate = new Date(a.endDate);
        let statusLabel: 'upcoming' | 'active' | 'ended' = 'upcoming';
        if (now > endDate) statusLabel = 'ended';
        else if (now >= startDate) statusLabel = 'active';

        return {
          assignmentId: a.id,
          examId: a.examId,
          examTitle: exam.title,
          version: 1,
          questionCount: exam.questionCount ?? 0,
          duration: exam.duration,
          totalPoints: exam.totalPoints,
          createdAt: a.createdAt,
          startDate: a.startDate,
          endDate: a.endDate,
          statusLabel,
          participatedCount,
          totalStudentCount,
          avgScore,
          passRate,
          highestScore,
          highestScoreStudentName,
          notParticipatedStudents,
          studentResults,
        };
      }),
    );

    return { data: result.filter(Boolean) };
  }

  // ── Access check ─────────────────────────────────────────────────────────────

  private checkAccess(cls: ClassEntity, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (
      user.role === Role.COURSE &&
      cls.organizationId !== user.organizationId
    ) {
      throw new ForbiddenException('Bu sinifə icazəniz yoxdur');
    }
    if (user.role === Role.TEACHER && cls.teacherId !== user.id) {
      throw new ForbiddenException('Bu sinifə icazəniz yoxdur');
    }
  }
}
