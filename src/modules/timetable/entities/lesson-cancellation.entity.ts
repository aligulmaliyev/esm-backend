import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('lesson_cancellations')
export class LessonCancellation extends BaseEntity {
  @Column()
  timetableEntryId!: string;

  @Column()
  className!: string;

  @Column({ length: 10 })
  date!: string; // "YYYY-MM-DD"

  @Column({ nullable: true, type: 'varchar' })
  reason!: string | null;

  @Column({ default: 'other' })
  reasonCategory!: string;

  @Column()
  cancelledBy!: string;

  @Column({ default: false })
  notifiedStudents!: boolean;

  @Column({ default: false })
  notifiedParents!: boolean;

  @Column({ default: false })
  notifiedViaEmail!: boolean;

  @Column({ default: false })
  hasMakeUp!: boolean;

  @Column({ nullable: true, type: 'varchar' })
  confirmedMakeUpId!: string | null;
}
