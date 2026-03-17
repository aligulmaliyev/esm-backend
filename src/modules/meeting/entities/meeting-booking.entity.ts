import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('meeting_bookings')
export class MeetingBooking extends BaseEntity {
  @Column() slotId!: string;
  @Column() parentId!: string;
  @Column() parentName!: string;
  @Column({ nullable: true, type: 'varchar' }) studentId!: string | null;
  @Column({ nullable: true, type: 'varchar' }) studentName!: string | null;
  @Column({ nullable: true, type: 'text' }) subject!: string | null;
  @Column({ nullable: true, type: 'text' }) notes!: string | null;
  @Column({ type: 'timestamptz' }) bookedAt!: Date;
  @Column({ nullable: true, type: 'timestamptz' }) cancelledAt!: Date | null;
}
