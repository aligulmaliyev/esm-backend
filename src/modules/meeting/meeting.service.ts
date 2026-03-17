import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { MeetingSlot, SlotBooking } from './entities/meeting-slot.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';
import {
  CreateBulkSlotsDto,
  BookSlotDto,
  CancelSlotDto,
  CompleteSlotDto,
  SlotFilterDto,
} from './dto/meeting.dto';

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

@Injectable()
export class MeetingService {
  constructor(
    @InjectRepository(MeetingSlot) private slotRepo: Repository<MeetingSlot>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
  ) {}

  async getSlots(
    user: User,
    filter?: SlotFilterDto,
  ): Promise<{ data: MeetingSlot[] }> {
    const qb = this.slotRepo.createQueryBuilder('s');

    if (user.role === Role.TEACHER) {
      qb.where('s.teacher_id = :tid', { tid: user.id });
    } else if (filter?.teacherId) {
      qb.where('s.teacher_id = :tid', { tid: filter.teacherId });
    }

    if (filter?.date) qb.andWhere('s.date = :date', { date: filter.date });
    if (filter?.status)
      qb.andWhere('s.status = :status', { status: filter.status });

    qb.orderBy('s.date', 'ASC').addOrderBy('s.start_time', 'ASC');
    const data = await qb.getMany();
    return { data };
  }

  async createBulkSlots(
    dto: CreateBulkSlotsDto,
    user: User,
  ): Promise<{ data: MeetingSlot[] }> {
    const slots: Partial<MeetingSlot>[] = [];
    const teacherName = `${user.firstName} ${user.lastName}`;

    for (const date of dto.dates) {
      let currentMinutes = timeToMinutes(dto.rangeStart);
      const endMinutes = timeToMinutes(dto.rangeEnd);

      while (currentMinutes + dto.duration <= endMinutes) {
        const startTime = minutesToTime(currentMinutes);
        const endTime = minutesToTime(currentMinutes + dto.duration);

        slots.push({
          teacherId: user.id,
          teacherName,
          teacherSubject: null,
          date,
          startTime,
          endTime,
          duration: dto.duration,
          location: dto.location ?? '',
          isRecurring: false,
          recurringDay: null,
          status: 'AVAILABLE',
          booking: null,
        });

        currentMinutes += dto.duration + (dto.breakTime ?? 0);
      }
    }

    const created = slots.map((s) => this.slotRepo.create(s));
    return { data: await this.slotRepo.save(created) };
  }

  async deleteSlot(id: string): Promise<{ data: null; message: string }> {
    const slot = await this.slotRepo.findOne({ where: { id } });
    if (!slot) throw new NotFoundException('Slot tapılmadı');
    await this.slotRepo.delete(id);
    return { data: null, message: 'Slot silindi' };
  }

  async bookSlot(
    slotId: string,
    dto: BookSlotDto,
    user: User,
  ): Promise<{ data: MeetingSlot }> {
    const slot = await this.slotRepo.findOne({ where: { id: slotId } });
    if (!slot) throw new NotFoundException('Slot tapılmadı');
    if (slot.status !== 'AVAILABLE')
      throw new BadRequestException('Bu slot artıq mövcud deyil');

    const parentName = `${user.firstName} ${user.lastName}`;

    const booking: SlotBooking = {
      id: randomUUID(),
      parentId: user.id,
      parentName,
      childId: dto.childId,
      childName: dto.childName,
      childClass: dto.childClass,
      subject: dto.subject,
      notes: dto.notes,
      bookedAt: new Date().toISOString(),
    };

    slot.status = 'BOOKED';
    slot.booking = booking;

    return { data: await this.slotRepo.save(slot) };
  }

  async cancelSlot(
    slotId: string,
    dto: CancelSlotDto,
    _user: User,
  ): Promise<{ data: MeetingSlot }> {
    const slot = await this.slotRepo.findOne({ where: { id: slotId } });
    if (!slot) throw new NotFoundException('Slot tapılmadı');

    if (slot.booking) {
      slot.booking = {
        ...slot.booking,
        cancelledAt: new Date().toISOString(),
        cancelReason: dto.reason,
      };
    }
    slot.status = 'CANCELLED';

    return { data: await this.slotRepo.save(slot) };
  }

  async completeSlot(
    slotId: string,
    dto: CompleteSlotDto,
  ): Promise<{ data: MeetingSlot }> {
    const slot = await this.slotRepo.findOne({ where: { id: slotId } });
    if (!slot) throw new NotFoundException('Slot tapılmadı');

    if (slot.booking) {
      slot.booking = {
        ...slot.booking,
        teacherNotes: dto.teacherNotes,
        completedAt: new Date().toISOString(),
      };
    }
    slot.status = 'COMPLETED';

    return { data: await this.slotRepo.save(slot) };
  }

  async getParentMeetings(user: User): Promise<{
    data: { available: Record<string, unknown>; bookings: MeetingSlot[] };
  }> {
    const parent = await this.parentRepo.findOne({
      where: { userId: user.id },
    });
    if (!parent) return { data: { available: {}, bookings: [] } };

    const children =
      parent.childrenIds.length > 0
        ? await this.studentRepo.findByIds(parent.childrenIds)
        : [];

    const teacherIds = [
      ...new Set(
        children.map((c) => c.teacherId).filter((t): t is string => t !== null),
      ),
    ];

    const today = new Date().toISOString().slice(0, 10);

    const available: Record<string, unknown> = {};
    if (teacherIds.length > 0) {
      const availableSlots = await this.slotRepo
        .createQueryBuilder('s')
        .where('s.teacher_id IN (:...tids)', { tids: teacherIds })
        .andWhere('s.status = :status', { status: 'AVAILABLE' })
        .andWhere('s.date >= :today', { today })
        .orderBy('s.date', 'ASC')
        .addOrderBy('s.start_time', 'ASC')
        .getMany();

      for (const slot of availableSlots) {
        if (!available[slot.teacherId]) {
          available[slot.teacherId] = {
            teacherName: slot.teacherName,
            teacherSubject: slot.teacherSubject,
            slots: [],
          };
        }
        (available[slot.teacherId] as { slots: MeetingSlot[] }).slots.push(
          slot,
        );
      }
    }

    const bookings = await this.slotRepo
      .createQueryBuilder('s')
      .where(`s.booking->>'parentId' = :pid`, { pid: user.id })
      .andWhere('s.status = :status', { status: 'BOOKED' })
      .orderBy('s.date', 'ASC')
      .getMany();

    return { data: { available, bookings } };
  }
}
