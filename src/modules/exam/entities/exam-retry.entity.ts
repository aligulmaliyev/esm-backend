import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { RetryType } from '../../../shared/types/enums';

@Entity('exam_retries')
export class ExamRetry extends BaseEntity {
  @Column()
  examId!: string;

  @Column()
  studentId!: string;

  @Column({ default: '' })
  studentName!: string;

  @Column()
  grantedBy!: string;

  @Column({ default: '' })
  grantedByName!: string;

  @Column({ type: 'enum', enum: RetryType })
  retryType!: RetryType;

  @Column({ default: 'keep' })
  previousResultAction!: string;

  @Column({ nullable: true, type: 'varchar' })
  reason!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  reasonText!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  teacherNote!: string | null;

  @Column({ nullable: true, type: 'int' })
  customTimeLimit!: number | null;

  @Column({ type: 'timestamptz' })
  deadline!: Date;

  @Column({ default: 'granted' })
  status!: string;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  @Column({ nullable: true, type: 'varchar' })
  newAttemptId!: string | null;
}
