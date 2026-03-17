import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('lesson_reschedules')
export class LessonReschedule extends BaseEntity {
  @Column()
  timetableEntryId!: string;

  @Column()
  className!: string;

  @Column({ length: 10 })
  originalDate!: string;

  @Column({ length: 5 })
  originalStartTime!: string;

  @Column({ length: 10 })
  newDate!: string;

  @Column({ length: 5 })
  newStartTime!: string;

  @Column({ length: 5 })
  newEndTime!: string;

  @Column({ nullable: true, type: 'varchar' })
  newRoom!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  reason!: string | null;

  @Column({ default: false })
  isRecurring!: boolean;

  @Column()
  rescheduledBy!: string;
}
