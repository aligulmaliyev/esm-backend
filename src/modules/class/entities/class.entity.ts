import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { ClassStatus } from '../../../shared/types/enums';

interface ScheduleEntry {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string | null;
}

@Entity('classes')
export class ClassEntity extends BaseEntity {
  @Column()
  name!: string;

  @Column()
  subject!: string;

  @Column()
  teacherId!: string;

  @Column()
  teacherName!: string;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ type: 'enum', enum: ClassStatus, default: ClassStatus.ACTIVE })
  status!: ClassStatus;

  @Column({ default: 20 })
  capacity!: number;

  @Column({ default: '#3B82F6' })
  color!: string;

  @Column({ nullable: true, type: 'varchar' })
  description!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  academicYear!: string | null;

  @Column({ type: 'jsonb', default: '[]' })
  schedule!: ScheduleEntry[];
}
