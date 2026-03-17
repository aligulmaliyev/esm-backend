import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { ExamAttemptStatus } from '../../../shared/types/enums';

interface AttemptAnswer {
  questionId: string;
  answer: unknown;
  timeSpent?: number;
}

@Entity('exam_attempts')
export class ExamAttempt extends BaseEntity {
  @Column()
  examId!: string;

  @Column()
  studentId!: string;

  @Column({ default: 1 })
  attemptNumber!: number;

  @Column({
    type: 'enum',
    enum: ExamAttemptStatus,
    default: ExamAttemptStatus.IN_PROGRESS,
  })
  status!: ExamAttemptStatus;

  @Column({ type: 'timestamptz' })
  startedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt!: Date | null;

  @Column({ nullable: true, type: 'int' })
  score!: number | null;

  @Column({ nullable: true, type: 'float' })
  percentage!: number | null;

  @Column({ type: 'jsonb', default: '[]' })
  answers!: AttemptAnswer[];

  @Column({ type: 'jsonb', nullable: true })
  activityLog!: Record<string, unknown> | null;

  @Column({ nullable: true, type: 'float' })
  integrityScore!: number | null;

  @Column({ name: 'is_canonical', default: false })
  isCanonical!: boolean;
}
