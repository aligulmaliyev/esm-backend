import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface GradebookWeights {
  exam: number;
  homework: number;
  attendance: number;
}

@Entity('gradebook_configs')
export class GradebookConfig extends BaseEntity {
  @Column({ unique: true })
  classId!: string;

  @Column({
    type: 'jsonb',
    default: '{"exam":40,"homework":40,"attendance":20}',
  })
  weights!: GradebookWeights;

  @Column({ type: 'jsonb', default: '{}' })
  manualOverrides!: Record<string, number | null>; // key: "studentId:assessmentId"
}
