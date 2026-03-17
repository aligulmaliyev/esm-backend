import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

export interface SlotBooking {
  id: string;
  parentId: string;
  parentName: string;
  parentPhone?: string;
  childId: string;
  childName: string;
  childClass?: string;
  subject?: string;
  notes?: string;
  teacherNotes?: string;
  bookedAt: string;
  cancelledAt?: string;
  cancelReason?: string;
  completedAt?: string;
}

@Entity('meeting_slots')
export class MeetingSlot extends BaseEntity {
  @Column() teacherId!: string;
  @Column() teacherName!: string;
  @Column({ nullable: true, type: 'varchar' }) teacherSubject!: string | null;
  @Column({ length: 10 }) date!: string; // "YYYY-MM-DD"
  @Column({ length: 5 }) startTime!: string; // "HH:mm"
  @Column({ length: 5 }) endTime!: string;
  @Column({ type: 'int', default: 30 }) duration!: number;
  @Column({ default: '' }) location!: string;
  @Column({ default: false }) isRecurring!: boolean;
  @Column({ nullable: true, type: 'int' }) recurringDay!: number | null;
  @Column({ default: 'AVAILABLE' }) status!: string;
  @Column({ type: 'jsonb', nullable: true }) booking!: SlotBooking | null;
}
