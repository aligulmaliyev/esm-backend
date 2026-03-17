import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface DateOverride {
  date: string;
  type: 'cancelled' | 'rescheduled';
  newDate?: string;
  newStartTime?: string;
  newEndTime?: string;
}

@Entity('timetable_entries')
export class TimetableEntry extends BaseEntity {
  @Column()
  teacherId!: string;

  @Column()
  teacherName!: string;

  @Column()
  classId!: string;

  @Column()
  className!: string;

  @Column()
  subject!: string;

  @Column({ type: 'int' })
  dayOfWeek!: number; // 1=Mon, 6=Sat

  @Column({ length: 5 })
  startTime!: string; // "14:00"

  @Column({ length: 5 })
  endTime!: string; // "15:30"

  @Column({ nullable: true, type: 'varchar' })
  room!: string | null;

  @Column({ default: '#0078d4' })
  color!: string;

  @Column({ default: true })
  isRecurring!: boolean;

  @Column({ default: false })
  isExtra!: boolean;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ nullable: true, type: 'varchar' })
  date!: string | null; // "YYYY-MM-DD" for one-time entries

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ type: 'jsonb', default: '[]' })
  overrides!: DateOverride[];
}
