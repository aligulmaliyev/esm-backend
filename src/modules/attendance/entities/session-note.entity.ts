import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('session_notes')
export class SessionNote extends BaseEntity {
  @Column()
  timetableEntryId!: string;

  @Column()
  classId!: string;

  @Column()
  teacherId!: string;

  @Column({ length: 10 })
  date!: string;

  @Column()
  topic!: string;

  @Column({ type: 'text' })
  covered!: string;

  @Column({ nullable: true, type: 'text' })
  homework!: string | null;

  @Column({ nullable: true, type: 'text' })
  note!: string | null;

  @Column({ default: false })
  isVisibleToParent!: boolean;
}
