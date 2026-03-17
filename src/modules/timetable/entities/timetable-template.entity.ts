import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface TemplateEntry {
  classId: string;
  className: string;
  subject: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string | null;
  color: string;
  isRecurring: boolean;
}

@Entity('timetable_templates')
export class TimetableTemplate extends BaseEntity {
  @Column()
  name!: string;

  @Column()
  teacherId!: string;

  @Column({ type: 'jsonb', default: '[]' })
  entries!: TemplateEntry[];
}
