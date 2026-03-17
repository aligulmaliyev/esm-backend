import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimetableEntry } from './entities/timetable-entry.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { LessonCancellation } from './entities/lesson-cancellation.entity';
import { LessonReschedule } from './entities/lesson-reschedule.entity';
import { MakeUpOption } from './entities/make-up-option.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { SessionNote } from '../attendance/entities/session-note.entity';
import { Student } from '../student/entities/student.entity';
import { PermissionRequest } from '../permission/entities/permission-request.entity';
import { UserResponse } from '../../shared/types/auth.types';
import { Role } from '../../shared/types/enums';
import {
  CreateTimetableEntryDto,
  CancelLessonDto,
  RescheduleLessonDto,
  CreateMakeUpOptionsDto,
  TimetableFilterDto,
} from './dto/timetable.dto';

@Injectable()
export class TimetableService {
  constructor(
    @InjectRepository(TimetableEntry)
    private entryRepo: Repository<TimetableEntry>,
    @InjectRepository(LessonCancellation)
    private cancelRepo: Repository<LessonCancellation>,
    @InjectRepository(LessonReschedule)
    private rescheduleRepo: Repository<LessonReschedule>,
    @InjectRepository(MakeUpOption)
    private makeUpRepo: Repository<MakeUpOption>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(SessionNote)
    private sessionNoteRepo: Repository<SessionNote>,
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(PermissionRequest)
    private permissionRepo: Repository<PermissionRequest>,

    @InjectRepository(ClassEntity)
    private classRepo: Repository<ClassEntity>,
  ) {}

  // ── Private helper: rebuild class.schedule from timetable_entry table ─────────

  private async syncClassSchedule(classId: string): Promise<void> {
    if (!classId) return;
    const activeEntries = await this.entryRepo.find({
      where: { classId, isActive: true, isRecurring: true },
    });
    const schedule = activeEntries.map((e) => ({
      dayOfWeek: e.dayOfWeek,
      startTime: e.startTime,
      endTime: e.endTime,
      room: e.room,
    }));
    await this.classRepo.update(classId, { schedule } as Partial<ClassEntity>);
  }

  // ── GET /timetable — role-based ──────────────────────────────────────────────

  async findAll(
    user: UserResponse,
    filter: TimetableFilterDto,
  ): Promise<{ data: TimetableEntry[] }> {
    const qb = this.entryRepo
      .createQueryBuilder('e')
      .where('e.is_active = true');

    if (user.role === Role.TEACHER) {
      qb.andWhere('e.teacher_id = :tid', { tid: user.id });
    } else if (user.role === Role.COURSE) {
      qb.andWhere('e.organization_id = :orgId', { orgId: user.organizationId });
    }

    if (filter.classId) {
      qb.andWhere('e.class_id = :classId', { classId: filter.classId });
    }
    if (filter.room) {
      qb.andWhere('e.room ILIKE :room', { room: `%${filter.room}%` });
    }
    if (filter.teacherId && user.role !== Role.TEACHER) {
      qb.andWhere('e.teacher_id = :tid', { tid: filter.teacherId });
    }

    qb.orderBy('e.day_of_week', 'ASC').addOrderBy('e.start_time', 'ASC');

    return { data: await qb.getMany() };
  }

  // ── GET /timetable/entries/:id ───────────────────────────────────────────────

  async findOne(id: string): Promise<{ data: TimetableEntry }> {
    const entry = await this.entryRepo.findOne({ where: { id } });
    if (!entry) throw new NotFoundException('Qeyd tapılmadı');
    return { data: entry };
  }

  // ── POST /timetable/entries ──────────────────────────────────────────────────

  async create(
    dto: CreateTimetableEntryDto,
    user: UserResponse,
  ): Promise<{ data: TimetableEntry }> {
    // Conflict check for recurring entries
    if (dto.isRecurring !== false && !dto.isExtra) {
      const conflicts = await this.entryRepo
        .createQueryBuilder('e')
        .where('e.teacher_id = :tid', { tid: user.id })
        .andWhere('e.is_active = true')
        .andWhere('e.is_recurring = true')
        .andWhere('e.day_of_week = :dow', { dow: dto.dayOfWeek })
        .andWhere('e.start_time < :end', { end: dto.endTime })
        .andWhere('e.end_time > :start', { start: dto.startTime })
        .getMany();

      if (conflicts.length > 0) {
        const c = conflicts[0];
        throw new BadRequestException(
          `Cədvəl konflikti: Bu vaxtda artıq "${c.className}" sinifi üçün dərs var (${c.startTime}-${c.endTime})`,
        );
      }
    }

    const entry = this.entryRepo.create({
      ...dto,
      teacherId: user.id,
      teacherName: `${user.firstName} ${user.lastName}`,
      organizationId: user.organizationId ?? null,
      color: dto.color ?? '#0078d4',
      isRecurring: dto.isRecurring ?? true,
      isExtra: dto.isExtra ?? false,
      room: dto.room ?? null,
      date: dto.date ?? null,
    });
    const saved = await this.entryRepo.save(entry);

    // Sync class.schedule for recurring entries only (not extras)
    if (saved.classId && saved.isRecurring && !saved.isExtra) {
      await this.syncClassSchedule(saved.classId);
    }

    return { data: saved };
  }

  // ── PUT /timetable/entries/:id ───────────────────────────────────────────────

  async update(
    id: string,
    dto: Partial<CreateTimetableEntryDto>,
  ): Promise<{ data: TimetableEntry }> {
    const existing = await this.entryRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException('Qeyd tapılmadı');

    // ── Conflict check when day/time is being changed ──
    if (dto.dayOfWeek !== undefined || dto.startTime !== undefined || dto.endTime !== undefined) {
      const newDayOfWeek = dto.dayOfWeek ?? existing.dayOfWeek;
      const newStartTime = dto.startTime ?? existing.startTime;
      const newEndTime = dto.endTime ?? existing.endTime;

      const conflicts = await this.entryRepo
        .createQueryBuilder('e')
        .where('e.teacher_id = :tid', { tid: existing.teacherId })
        .andWhere('e.is_active = true')
        .andWhere('e.id != :id', { id })
        .andWhere('e.day_of_week = :dow', { dow: newDayOfWeek })
        .andWhere('e.start_time < :end', { end: newEndTime })
        .andWhere('e.end_time > :start', { start: newStartTime })
        .getMany();

      if (conflicts.length > 0) {
        const c = conflicts[0];
        const DAY_NAMES: Record<number, string> = {
          1: 'Bazar ertəsi', 2: 'Çərşənbə axşamı', 3: 'Çərşənbə',
          4: 'Cümə axşamı', 5: 'Cümə', 6: 'Şənbə',
        };
        const dayName = DAY_NAMES[newDayOfWeek] ?? `Gün ${newDayOfWeek}`;
        throw new BadRequestException(
          `Cədvəl konflikti: ${dayName} ${newStartTime}-${newEndTime} vaxtında artıq "${c.className}" sinifi üçün dərs var (${c.startTime}-${c.endTime})`,
        );
      }
    }

    const updatePayload: Partial<TimetableEntry> = {
      ...(dto.classId !== undefined && { classId: dto.classId }),
      ...(dto.className !== undefined && { className: dto.className }),
      ...(dto.subject !== undefined && { subject: dto.subject }),
      ...(dto.dayOfWeek !== undefined && { dayOfWeek: dto.dayOfWeek }),
      ...(dto.startTime !== undefined && { startTime: dto.startTime }),
      ...(dto.endTime !== undefined && { endTime: dto.endTime }),
      ...(dto.room !== undefined && { room: dto.room }),
      ...(dto.color !== undefined && { color: dto.color }),
      ...(dto.isRecurring !== undefined && { isRecurring: dto.isRecurring }),
      ...(dto.isExtra !== undefined && { isExtra: dto.isExtra }),
      ...(dto.date !== undefined && { date: dto.date }),
    };
    await this.entryRepo.update(id, updatePayload);
    const updated = await this.entryRepo.findOne({ where: { id } });
    if (!updated) throw new NotFoundException('Qeyd tapılmadı');

    // Sync class.schedule for recurring entries
    if (existing.classId && existing.isRecurring && !existing.isExtra) {
      await this.syncClassSchedule(existing.classId);
    }

    return { data: updated };
  }

  // ── DELETE /timetable/entries/:id ────────────────────────────────────────────

  async remove(id: string): Promise<{ data: null; message: string }> {
    const entry = await this.entryRepo.findOne({ where: { id } });
    if (!entry) throw new NotFoundException('Qeyd tapılmadı');

    await this.entryRepo.update(id, { isActive: false } as Partial<TimetableEntry>);

    // Sync class.schedule for recurring entries
    if (entry.classId && entry.isRecurring && !entry.isExtra) {
      await this.syncClassSchedule(entry.classId);
    }

    return { data: null, message: 'Dərs silindi' };
  }

  // ── POST /timetable/entries/:id/cancel-lesson ────────────────────────────────

  async cancelLesson(
    id: string,
    dto: CancelLessonDto,
    user: UserResponse,
  ): Promise<{ data: LessonCancellation }> {
    const entry = await this.entryRepo.findOne({ where: { id } });
    if (!entry) throw new NotFoundException('Qeyd tapılmadı');

    const cancellation = this.cancelRepo.create({
      timetableEntryId: id,
      className: entry.className,
      date: dto.date,
      reason: dto.reason ?? null,
      reasonCategory: dto.reasonCategory,
      cancelledBy: user.id,
      notifiedStudents: dto.notifyStudents,
      notifiedParents: dto.notifyParents,
      notifiedViaEmail: dto.notifyViaEmail,
      hasMakeUp: dto.offerMakeUp,
      confirmedMakeUpId: null,
    });
    return { data: await this.cancelRepo.save(cancellation) };
  }

  // ── POST /timetable/entries/:id/cancel?date=... ───────────────────────────────

  async cancelSimple(
    id: string,
    date: string,
    user: UserResponse,
  ): Promise<{ data: LessonCancellation }> {
    return this.cancelLesson(
      id,
      {
        date,
        reasonCategory: 'other',
        notifyStudents: false,
        notifyParents: false,
        notifyViaEmail: false,
        offerMakeUp: false,
      },
      user,
    );
  }

  // ── POST /timetable/entries/:id/reschedule ────────────────────────────────────

  async reschedule(
    id: string,
    dto: RescheduleLessonDto,
    user: UserResponse,
  ): Promise<{ data: LessonReschedule }> {
    const entry = await this.entryRepo.findOne({ where: { id } });
    if (!entry) throw new NotFoundException('Qeyd tapılmadı');

    if (dto.isRecurring) {
      const newDay = new Date(dto.newDate).getDay();
      const updatePayload: Partial<TimetableEntry> = {
        dayOfWeek: newDay,
        startTime: dto.newStartTime,
        endTime: dto.newEndTime,
        room: dto.newRoom ?? entry.room,
      };
      await this.entryRepo.update(id, updatePayload);

      // Sync class.schedule
      if (entry.classId) {
        await this.syncClassSchedule(entry.classId);
      }
    }

    const reschedule = this.rescheduleRepo.create({
      timetableEntryId: id,
      className: entry.className,
      originalDate: dto.originalDate,
      originalStartTime: entry.startTime,
      newDate: dto.newDate,
      newStartTime: dto.newStartTime,
      newEndTime: dto.newEndTime,
      newRoom: dto.newRoom ?? null,
      reason: dto.reason ?? null,
      isRecurring: dto.isRecurring,
      rescheduledBy: user.id,
    });
    return { data: await this.rescheduleRepo.save(reschedule) };
  }

  // ── GET /timetable/cancellations ──────────────────────────────────────────────

  async getCancellations(
    user: UserResponse,
    classId?: string,
  ): Promise<{ data: LessonCancellation[] }> {
    const qb = this.cancelRepo.createQueryBuilder('c');

    if (user.role === Role.TEACHER) {
      const entries = await this.entryRepo.find({
        where: { teacherId: user.id },
      });
      const entryIds = entries.map((e) => e.id);
      if (entryIds.length === 0) return { data: [] };
      qb.andWhere('c.timetable_entry_id IN (:...ids)', { ids: entryIds });
    }

    if (classId) {
      const classEntries = await this.entryRepo.find({
        where: { classId },
        select: ['id'],
      });
      const classEntryIds = classEntries.map((e) => e.id);
      if (classEntryIds.length === 0) return { data: [] };
      qb.andWhere('c.timetable_entry_id IN (:...classEntryIds)', { classEntryIds });
    }

    qb.orderBy('c.date', 'DESC');
    return { data: await qb.getMany() };
  }

  // ── POST /timetable/makeup ────────────────────────────────────────────────────

  async createMakeUpOptions(
    dto: CreateMakeUpOptionsDto,
  ): Promise<{ data: MakeUpOption[] }> {
    const options = dto.options.map((o) =>
      this.makeUpRepo.create({
        ...o,
        cancellationId: dto.cancellationId,
        room: o.room ?? null,
        votes: [],
        status: 'proposed',
      }),
    );
    return { data: await this.makeUpRepo.save(options) };
  }

  // ── POST /timetable/makeup/:id/vote ──────────────────────────────────────────

  async voteOnMakeUp(
    id: string,
    userId: string,
    vote: 'yes' | 'no',
  ): Promise<{ data: MakeUpOption }> {
    const option = await this.makeUpRepo.findOne({ where: { id } });
    if (!option) throw new NotFoundException('Make-up tapılmadı');

    const existing = option.votes.findIndex((v) => v.studentId === userId);
    if (existing >= 0) {
      option.votes[existing] = { studentId: userId, vote };
    } else {
      option.votes.push({ studentId: userId, vote });
    }
    return { data: await this.makeUpRepo.save(option) };
  }

  // ── POST /timetable/makeup/:id/confirm ───────────────────────────────────────

  async confirmMakeUp(id: string): Promise<{ data: MakeUpOption }> {
    const option = await this.makeUpRepo.findOne({ where: { id } });
    if (!option) throw new NotFoundException('Make-up tapılmadı');

    option.status = 'confirmed';
    await this.cancelRepo.update(option.cancellationId, {
      confirmedMakeUpId: id,
      hasMakeUp: true,
    } as Partial<LessonCancellation>);
    return { data: await this.makeUpRepo.save(option) };
  }

  // ── GET /timetable/conflicts ──────────────────────────────────────────────────

  async checkConflicts(
    user: UserResponse,
    filter: TimetableFilterDto,
  ): Promise<{ data: TimetableEntry[] }> {
    if (!filter.dayOfWeek || !filter.startTime || !filter.endTime) {
      return { data: [] };
    }

    const qb = this.entryRepo
      .createQueryBuilder('e')
      .where('e.day_of_week = :day', { day: parseInt(filter.dayOfWeek, 10) })
      .andWhere('e.is_active = true')
      .andWhere('e.start_time < :end', { end: filter.endTime })
      .andWhere('e.end_time > :start', { start: filter.startTime });

    if (user.role === Role.TEACHER) {
      qb.andWhere('e.teacher_id = :tid', { tid: user.id });
    }
    if (filter.excludeId) {
      qb.andWhere('e.id != :eid', { eid: filter.excludeId });
    }

    return { data: await qb.getMany() };
  }

  // ── GET /timetable/statistics?month=2026-03 ───────────────────────────────────

  async getStatistics(
    user: UserResponse,
    month: string,
  ): Promise<{ data: Record<string, unknown> }> {
    const qb = this.entryRepo.createQueryBuilder('e');
    if (user.role === Role.TEACHER) {
      qb.andWhere('e.teacher_id = :tid', { tid: user.id });
    }
    const entries = await qb.getMany();
    const cancellations = await this.cancelRepo.find();
    const reschedules = await this.rescheduleRepo.find();

    const extras = entries.filter((e) => e.isExtra);
    const recurring = entries.filter((e) => e.isRecurring && !e.isExtra);

    const inMonth = (date: string | null): boolean =>
      date !== null && date.startsWith(month);

    const monthCancels = cancellations.filter((c) => inMonth(c.date));
    const monthReschedules = reschedules.filter((r) => inMonth(r.newDate));
    const monthExtras = extras.filter((e) => inMonth(e.date));

    const planned = recurring.length * 4 + monthExtras.length;
    const cancelled = monthCancels.length;
    const rescheduled = monthReschedules.length;
    const completed = Math.max(0, planned - cancelled);

    return {
      data: {
        month,
        planned,
        completed,
        cancelled,
        rescheduled,
        extra: monthExtras.length,
        completionRate:
          planned > 0 ? Math.round((completed / planned) * 100 * 10) / 10 : 100,
        cancellations: monthCancels.map((c) => ({
          date: c.date,
          className: c.className,
          reason: c.reason,
        })),
        reschedules: monthReschedules.map((r) => ({
          date: r.originalDate,
          className: r.className,
          originalTime: r.originalStartTime,
          newTime: r.newStartTime,
        })),
        extras: monthExtras.map((e) => ({
          date: e.date,
          className: e.className,
          time: e.startTime,
        })),
      },
    };
  }

  // ── GET /student/timetable ────────────────────────────────────────────────────

  async getStudentTimetable(
    user: UserResponse,
  ): Promise<{ data: TimetableEntry[] }> {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student?.classId) return { data: [] };
    return {
      data: await this.entryRepo.find({
        where: { classId: student.classId, isActive: true },
      }),
    };
  }

  // ── GET /parent/timetable ─────────────────────────────────────────────────────

  async getParentTimetable(
    user: UserResponse,
    childId?: string,
  ): Promise<{ data: TimetableEntry[] }> {
    // Find students where parentId = user.id
    const qb = this.studentRepo
      .createQueryBuilder('s')
      .where('s.parent_id = :pid', { pid: user.id })
      .andWhere('s.is_active = true');

    if (childId) {
      qb.andWhere('s.id = :childId', { childId });
    }

    const children = await qb.getMany();
    if (children.length === 0) return { data: [] };

    const classIds = [
      ...new Set(
        children
          .map((c) => c.classId)
          .filter((id): id is string => id !== null),
      ),
    ];
    if (classIds.length === 0) return { data: [] };

    const entries = await this.entryRepo
      .createQueryBuilder('e')
      .where('e.class_id IN (:...classIds)', { classIds })
      .andWhere('e.is_active = true')
      .orderBy('e.day_of_week', 'ASC')
      .addOrderBy('e.start_time', 'ASC')
      .getMany();

    return { data: entries };
  }

  // ── GET /course/timetable ─────────────────────────────────────────────────────

  async getCourseTimetable(
    user: UserResponse,
    filter: TimetableFilterDto,
  ): Promise<{ data: TimetableEntry[] }> {
    const qb = this.entryRepo
      .createQueryBuilder('e')
      .where('e.is_active = true')
      .andWhere('e.organization_id = :orgId', { orgId: user.organizationId });

    if (filter.teacherId) {
      qb.andWhere('e.teacher_id = :tid', { tid: filter.teacherId });
    }
    if (filter.classId) {
      qb.andWhere('e.class_id = :cid', { cid: filter.classId });
    }

    qb.orderBy('e.day_of_week', 'ASC').addOrderBy('e.start_time', 'ASC');
    return { data: await qb.getMany() };
  }

  // ── GET /course/timetable/stats ───────────────────────────────────────────────

  async getCourseStats(
    user: UserResponse,
  ): Promise<{ data: Record<string, unknown> }> {
    const entries = await this.entryRepo.find({
      where: { organizationId: user.organizationId, isActive: true },
    });

    const teacherMap = new Map<
      string,
      { name: string; entries: number; minutes: number }
    >();
    const roomMap = new Map<string, number>();

    for (const e of entries) {
      const [sh, sm] = e.startTime.split(':').map(Number);
      const [eh, em] = e.endTime.split(':').map(Number);
      const mins = eh * 60 + em - (sh * 60 + sm);

      const t = teacherMap.get(e.teacherId) ?? {
        name: e.teacherName,
        entries: 0,
        minutes: 0,
      };
      t.entries++;
      t.minutes += mins;
      teacherMap.set(e.teacherId, t);

      if (e.room) {
        roomMap.set(e.room, (roomMap.get(e.room) ?? 0) + mins);
      }
    }

    const totalMinutes = entries.reduce((sum, e) => {
      const [sh, sm] = e.startTime.split(':').map(Number);
      const [eh, em] = e.endTime.split(':').map(Number);
      return sum + (eh * 60 + em - (sh * 60 + sm));
    }, 0);

    return {
      data: {
        teacherCount: teacherMap.size,
        totalEntries: entries.length,
        totalHours: Math.round((totalMinutes / 60) * 10) / 10,
        roomCount: roomMap.size,
        conflictCount: 0,
        teacherWorkload: Array.from(teacherMap.entries()).map(([tid, v]) => ({
          teacherId: tid,
          name: v.name,
          entries: v.entries,
          hours: Math.round((v.minutes / 60) * 10) / 10,
        })),
        roomUsage: Array.from(roomMap.entries()).map(([room, mins]) => ({
          room,
          hours: Math.round((mins / 60) * 10) / 10,
        })),
      },
    };
  }

  // ── GET /course/timetable/conflicts ──────────────────────────────────────────

  getCourseConflicts(user: UserResponse): { data: unknown[] } {
    // Simplified: return empty for now
    void user;
    return { data: [] };
  }

  // ── Attendance ────────────────────────────────────────────────────────────────

  async getClassAttendance(
    classId: string,
    date?: string,
    month?: string,
  ): Promise<{ data: unknown[] }> {
    // ── Monthly view: records + per-student enrollment date metadata ───────────
    if (!date && month) {
      const [records, students] = await Promise.all([
        this.attendanceRepo
          .createQueryBuilder('a')
          .where('a.class_id = :classId', { classId })
          .andWhere('a.date LIKE :month', { month: `${month}%` })
          .orderBy('a.date', 'DESC')
          .addOrderBy('a.student_name', 'ASC')
          .getMany(),
        this.studentRepo.find({ where: { classId } }),
      ]);
      // Attach enrolledAt to each record so the frontend can grey-out pre-enrollment days
      const enrollMap = new Map(students.map((s) => [s.id, s.classEnrolledAt ?? null]));
      const enriched = records.map((r) => ({
        ...r,
        classEnrolledAt: enrollMap.get(r.studentId) ?? null,
      }));
      return { data: enriched };
    }

    // ── Daily view: students enrolled on/before target date + permission merge ──
    const targetDate = date ?? new Date().toISOString().slice(0, 10);

    // Only include students who were enrolled by the target date.
    // NULL classEnrolledAt = legacy student (no enrollment date tracked) → always include.
    const allStudents = await this.studentRepo.find({ where: { classId } });
    const students = allStudents.filter(
      (s) => !s.classEnrolledAt || s.classEnrolledAt <= targetDate,
    );
    if (students.length === 0) return { data: [] };

    // Existing attendance records for this date
    const records = await this.attendanceRepo.find({
      where: { classId, date: targetDate },
    });
    const recordMap = new Map(records.map((r) => [r.studentId, r]));

    // Approved permissions for this date
    const permissions = await this.permissionRepo.find({
      where: { classId, date: targetDate, status: 'APPROVED' },
    });
    const permMap = new Map(permissions.map((p) => [p.studentId, p]));

    const data = students.map((student) => {
      const record = recordMap.get(student.id);
      const perm = permMap.get(student.id);

      let status: string | null = record?.status ?? null;
      let autoExcused = false;
      let note: string | null = record?.note ?? null;

      // No attendance yet but approved permission → auto-EXCUSED
      if (!status && perm) {
        status = 'EXCUSED';
        autoExcused = true;
        note = `İcazə verildi: ${perm.reason}`;
      }

      return {
        id: record?.id ?? null,
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        firstName: student.firstName,
        lastName: student.lastName,
        classId,
        date: targetDate,
        status,
        note,
        teacherId: record?.teacherId ?? null,
        classEnrolledAt: student.classEnrolledAt ?? null,
        hasPermission: !!perm,
        autoExcused,
        permission: perm
          ? {
              id: perm.id,
              type: perm.type,
              reason: perm.reason,
              reasonText: perm.reasonText,
              estimatedLateMinutes: perm.estimatedLateMinutes,
              parentApproval: perm.parentApproval,
              createdByName: perm.createdByName,
            }
          : null,
      };
    });

    data.sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
    );

    return { data };
  }

  async getAttendanceStats(
    classId: string,
  ): Promise<{ data: Record<string, unknown> }> {
    const all = await this.attendanceRepo.find({ where: { classId } });

    if (all.length === 0) {
      return {
        data: {
          overallRate: 0,
          monthRate: 0,
          mostAbsentStudentId: null,
          mostAbsentDays: 0,
          todayRecorded: false,
          todayPresent: 0,
          todayTotal: 0,
        },
      };
    }

    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = today.slice(0, 7);

    const present = all.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE',
    ).length;
    const overallRate = Math.round((present / all.length) * 1000) / 10;

    const monthRecords = all.filter((r) => r.date.startsWith(currentMonth));
    const monthPresent = monthRecords.filter(
      (r) => r.status === 'PRESENT' || r.status === 'LATE',
    ).length;
    const monthRate =
      monthRecords.length > 0
        ? Math.round((monthPresent / monthRecords.length) * 1000) / 10
        : 0;

    const absentCounts = new Map<string, number>();
    all
      .filter((r) => r.status === 'ABSENT')
      .forEach((r) =>
        absentCounts.set(r.studentId, (absentCounts.get(r.studentId) ?? 0) + 1),
      );

    let mostAbsentStudentId: string | null = null;
    let mostAbsentDays = 0;
    absentCounts.forEach((count, sid) => {
      if (count > mostAbsentDays) {
        mostAbsentDays = count;
        mostAbsentStudentId = sid;
      }
    });

    const todayRecords = all.filter((r) => r.date === today);

    return {
      data: {
        overallRate,
        monthRate,
        mostAbsentStudentId,
        mostAbsentDays,
        todayRecorded: todayRecords.length > 0,
        todayPresent: todayRecords.filter((r) => r.status === 'PRESENT').length,
        todayTotal: todayRecords.length,
      },
    };
  }

  async saveAttendance(
    classId: string,
    body: {
      date: string;
      records: Array<{ studentId: string; status: string; note?: string }>;
    },
    user: UserResponse,
  ): Promise<{ data: AttendanceRecord[] }> {
    // Fetch approved permissions for this class+date to auto-EXCUSED
    const permissions = await this.permissionRepo.find({
      where: { classId, date: body.date, status: 'APPROVED' },
    });
    const permMap = new Map(permissions.map((p) => [p.studentId, p]));

    const results: AttendanceRecord[] = [];

    for (const rec of body.records) {
      const student = await this.studentRepo.findOne({
        where: { id: rec.studentId },
      });
      const studentName = student
        ? `${student.firstName} ${student.lastName}`
        : rec.studentId;

      // If approved permission exists, override status to EXCUSED
      const perm = permMap.get(rec.studentId);
      const finalStatus = perm ? 'EXCUSED' : rec.status;
      const finalNote = perm
        ? `İcazə verildi: ${perm.reason}`
        : (rec.note ?? null);

      const existing = await this.attendanceRepo.findOne({
        where: { classId, studentId: rec.studentId, date: body.date },
      });

      if (existing) {
        await this.attendanceRepo.update(existing.id, {
          status: finalStatus,
          note: finalNote,
        } as Partial<AttendanceRecord>);
        const updated = await this.attendanceRepo.findOne({
          where: { id: existing.id },
        });
        if (updated) results.push(updated);
      } else {
        const record = this.attendanceRepo.create({
          classId,
          studentId: rec.studentId,
          studentName,
          date: body.date,
          status: finalStatus,
          note: finalNote,
          teacherId: user.id,
        });
        results.push(await this.attendanceRepo.save(record));
      }

      // Mark permission as applied
      if (perm && !perm.appliedToAttendance) {
        perm.appliedToAttendance = true;
        await this.permissionRepo.save(perm);
      }
    }

    return { data: results };
  }

  // ── Session Notes ─────────────────────────────────────────────────────────────

  async getSessionNotes(
    timetableEntryId?: string,
    classId?: string,
  ): Promise<{ data: SessionNote[] }> {
    const qb = this.sessionNoteRepo.createQueryBuilder('sn');
    if (timetableEntryId) {
      qb.andWhere('sn.timetable_entry_id = :tid', { tid: timetableEntryId });
    }
    if (classId) {
      qb.andWhere('sn.class_id = :cid', { cid: classId });
    }
    qb.orderBy('sn.date', 'DESC');
    return { data: await qb.getMany() };
  }

  async getSessionNotesByStudent(
    studentId: string,
  ): Promise<{ data: SessionNote[] }> {
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });
    if (!student?.classId) return { data: [] };
    return {
      data: await this.sessionNoteRepo.find({
        where: { classId: student.classId, isVisibleToParent: true },
      }),
    };
  }

  async createSessionNote(
    dto: {
      timetableEntryId: string;
      classId: string;
      date: string;
      topic: string;
      covered: string;
      homework?: string;
      note?: string;
      isVisibleToParent?: boolean;
    },
    user: UserResponse,
  ): Promise<{ data: SessionNote }> {
    const sessionNote = this.sessionNoteRepo.create({
      timetableEntryId: dto.timetableEntryId,
      classId: dto.classId,
      teacherId: user.id,
      date: dto.date,
      topic: dto.topic,
      covered: dto.covered,
      homework: dto.homework ?? null,
      note: dto.note ?? null,
      isVisibleToParent: dto.isVisibleToParent ?? false,
    });
    return { data: await this.sessionNoteRepo.save(sessionNote) };
  }

  async updateSessionNote(
    id: string,
    dto: Partial<{
      topic: string;
      covered: string;
      homework: string;
      note: string;
      isVisibleToParent: boolean;
    }>,
  ): Promise<{ data: SessionNote }> {
    await this.sessionNoteRepo.update(id, dto as Partial<SessionNote>);
    const updated = await this.sessionNoteRepo.findOne({ where: { id } });
    if (!updated) throw new NotFoundException('Qeyd tapılmadı');
    return { data: updated };
  }
}
