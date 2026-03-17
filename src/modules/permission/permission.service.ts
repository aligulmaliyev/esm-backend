import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PermissionRequest } from './entities/permission-request.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { TimetableEntry } from '../timetable/entities/timetable-entry.entity';
import { User } from '../../users/user.entity';
import {
  CreatePermissionDto,
  RejectPermissionDto,
  ParentRejectDto,
  CreatePermissionForChildDto,
  TeacherExcuseDto,
} from './dto/permission.dto';

const AZ_DAY = ['B.', 'B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.'];
const AZ_MONTH = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'İyun',
  'İyul',
  'Avqust',
  'Sentyabr',
  'Oktyabr',
  'Noyabr',
  'Dekabr',
];

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dayLabel(d: Date): string {
  return `${AZ_DAY[d.getDay()]} ${d.getDate()} ${AZ_MONTH[d.getMonth()]}`;
}

@Injectable()
export class PermissionService {
  constructor(
    @InjectRepository(PermissionRequest)
    private permRepo: Repository<PermissionRequest>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(TimetableEntry)
    private timetableRepo: Repository<TimetableEntry>,
  ) {}

  async create(dto: CreatePermissionDto, user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');

    const perm = await this.permRepo.save(
      this.permRepo.create({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        classId: student.classId ?? '',
        className: student.className ?? '',
        teacherId: student.teacherId ?? '',
        date: dto.date,
        timetableEntryId: dto.timetableEntryId ?? null,
        lessonTime: dto.lessonTime ?? null,
        type: dto.type,
        estimatedLateMinutes: dto.estimatedLateMinutes ?? null,
        reason: dto.reason,
        reasonText: dto.reasonText ?? null,
        additionalNote: dto.additionalNote ?? null,
        createdBy: 'student',
        createdByName: `${user.firstName} ${user.lastName}`,
        parentApproval: 'PENDING',
        parentApprovalBy: null,
        parentApprovalAt: null,
        parentNote: null,
        status: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        rejectionReason: null,
        appliedToAttendance: false,
      }),
    );
    return { data: perm };
  }

  async getMyRequests(user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student) return { data: [] };

    const data = await this.permRepo.find({
      where: { studentId: student.id },
      order: { createdAt: 'DESC' },
    });
    return { data };
  }

  async cancel(id: string, _user: User) {
    const perm = await this.permRepo.findOne({ where: { id } });
    if (!perm) throw new NotFoundException('İcazə sorğusu tapılmadı');
    await this.permRepo.remove(perm);
    return { data: { id } };
  }

  async getForTeacher(user: User, classId?: string, status?: string) {
    const qb = this.permRepo
      .createQueryBuilder('p')
      .where('p.teacher_id = :tid', { tid: user.id });

    if (classId) qb.andWhere('p.class_id = :classId', { classId });
    if (status) qb.andWhere('UPPER(p.status) = UPPER(:status)', { status });

    qb.orderBy('p.created_at', 'DESC');
    const data = await qb.getMany();
    return { data };
  }

  async approve(id: string, user: User) {
    const perm = await this.permRepo.findOne({ where: { id } });
    if (!perm) throw new NotFoundException('İcazə sorğusu tapılmadı');

    perm.status = 'APPROVED';
    perm.reviewedBy = user.id;
    perm.reviewedAt = new Date();
    await this.permRepo.save(perm);

    // Apply to attendance if exists
    const attendance = await this.attendanceRepo.findOne({
      where: {
        studentId: perm.studentId,
        date: perm.date,
        classId: perm.classId,
      },
    });
    if (attendance) {
      attendance.status = 'EXCUSED';
      attendance.note = `İcazə verildi: ${perm.reason}`;
      await this.attendanceRepo.save(attendance);
      perm.appliedToAttendance = true;
      await this.permRepo.save(perm);
    }

    return { data: perm };
  }

  async reject(id: string, dto: RejectPermissionDto, user: User) {
    const perm = await this.permRepo.findOne({ where: { id } });
    if (!perm) throw new NotFoundException('İcazə sorğusu tapılmadı');

    perm.status = 'REJECTED';
    perm.reviewedBy = user.id;
    perm.reviewedAt = new Date();
    perm.rejectionReason = dto.reason ?? null;
    await this.permRepo.save(perm);

    return { data: perm };
  }

  async getParentRequests(user: User, childId?: string, status?: string) {
    const parent = await this.parentRepo.findOne({
      where: { userId: user.id },
    });
    if (!parent) return { data: [] };

    const qb = this.permRepo.createQueryBuilder('p');

    if (childId) {
      qb.where('p.student_id = :childId', { childId });
    } else {
      if (parent.childrenIds.length === 0) return { data: [] };
      qb.where('p.student_id IN (:...childrenIds)', {
        childrenIds: parent.childrenIds,
      });
    }

    if (status) qb.andWhere('UPPER(p.status) = UPPER(:status)', { status });

    qb.orderBy('p.created_at', 'DESC');
    const data = await qb.getMany();
    return { data };
  }

  async parentApprove(id: string, user: User) {
    const perm = await this.permRepo.findOne({ where: { id } });
    if (!perm) throw new NotFoundException('İcazə sorğusu tapılmadı');

    perm.parentApproval = 'APPROVED';
    perm.parentApprovalBy = user.id;
    perm.parentApprovalAt = new Date();
    await this.permRepo.save(perm);

    return { data: perm };
  }

  async parentReject(id: string, dto: ParentRejectDto, user: User) {
    const perm = await this.permRepo.findOne({ where: { id } });
    if (!perm) throw new NotFoundException('İcazə sorğusu tapılmadı');

    perm.parentApproval = 'REJECTED';
    perm.parentApprovalBy = user.id;
    perm.parentApprovalAt = new Date();
    perm.parentNote = dto.note ?? null;
    await this.permRepo.save(perm);

    return { data: perm };
  }

  async getUpcomingLessons(user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student || !student.classId) return { data: [] };

    const today = new Date();

    const entries = await this.timetableRepo.find({
      where: { classId: student.classId, isActive: true },
    });

    const lessons: {
      id: string;
      classId: string;
      className: string;
      dayLabel: string;
      date: string;
      time: string;
    }[] = [];

    // Iterate next 14 days
    for (let offset = 0; offset < 14; offset++) {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      const dateStr = toDateStr(d);
      const jsDay = d.getDay(); // 0=Sun … 6=Sat

      for (const entry of entries) {
        // Recurring: match dayOfWeek (1=Mon…6=Sat, treat 7=Sun as 0)
        if (entry.isRecurring) {
          const entryDay = entry.dayOfWeek === 7 ? 0 : entry.dayOfWeek;
          if (entryDay !== jsDay) continue;
          // Skip if overridden as cancelled on this date
          const override = entry.overrides?.find((o) => o.date === dateStr);
          if (override?.type === 'cancelled') continue;
        } else {
          // One-time entry: must match exact date
          if (entry.date !== dateStr) continue;
        }

        lessons.push({
          id: `${entry.id}-${dateStr}`,
          classId: entry.classId,
          className: entry.className,
          dayLabel: dayLabel(d),
          date: dateStr,
          time: entry.startTime,
        });
      }
    }

    lessons.sort(
      (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
    );
    return { data: lessons };
  }

  async createForChild(dto: CreatePermissionForChildDto, user: User) {
    const student = await this.studentRepo.findOne({
      where: { id: dto.studentId },
    });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');

    const perm = await this.permRepo.save(
      this.permRepo.create({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        classId: student.classId ?? '',
        className: student.className ?? '',
        teacherId: student.teacherId ?? '',
        date: dto.date,
        timetableEntryId: dto.timetableEntryId ?? null,
        lessonTime: dto.lessonTime ?? null,
        type: dto.type,
        estimatedLateMinutes: dto.estimatedLateMinutes ?? null,
        reason: dto.reason,
        reasonText: dto.reasonText ?? null,
        additionalNote: dto.additionalNote ?? null,
        createdBy: 'parent',
        createdByName: `${user.firstName} ${user.lastName}`,
        parentApproval: 'APPROVED',
        parentApprovalBy: user.id,
        parentApprovalAt: new Date(),
        parentNote: null,
        status: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        rejectionReason: null,
        appliedToAttendance: false,
      }),
    );
    return { data: perm };
  }

  async teacherExcuse(dto: TeacherExcuseDto, user: User) {
    const student = await this.studentRepo.findOne({
      where: { id: dto.studentId },
    });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');

    const perm = await this.permRepo.save(
      this.permRepo.create({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        classId: dto.classId,
        className: student.className ?? '',
        teacherId: user.id,
        date: dto.date,
        timetableEntryId: null,
        lessonTime: dto.lessonTime ?? null,
        type: (dto.type ?? 'ABSENT').toUpperCase(),
        estimatedLateMinutes: null,
        reason: dto.reason,
        reasonText: dto.reasonText ?? null,
        additionalNote: null,
        createdBy: 'teacher',
        createdByName: `${user.firstName} ${user.lastName}`,
        parentApproval: 'NOT_REQUIRED',
        parentApprovalBy: null,
        parentApprovalAt: null,
        parentNote: null,
        status: 'APPROVED',
        reviewedBy: user.id,
        reviewedAt: new Date(),
        rejectionReason: null,
        appliedToAttendance: true,
      }),
    );

    // Also update existing attendance record to EXCUSED if present
    const attendance = await this.attendanceRepo.findOne({
      where: { studentId: dto.studentId, classId: dto.classId, date: dto.date },
    }).catch(() => null);

    if (attendance) {
      attendance.status = 'EXCUSED';
      attendance.note = dto.reasonText
        ? `${dto.reason}: ${dto.reasonText}`
        : dto.reason;
      await this.attendanceRepo.save(attendance);
    }

    return { data: perm };
  }
}
