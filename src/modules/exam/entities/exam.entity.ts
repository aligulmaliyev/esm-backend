import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { ExamStatus } from '../../../shared/types/enums';

@Entity('exams')
export class Exam extends BaseEntity {
  @Column()
  title!: string;

  @Column({ nullable: true, type: 'varchar' })
  description!: string | null;

  @Column()
  teacherId!: string;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  bankId!: string | null;

  @Column({ type: 'enum', enum: ExamStatus, default: ExamStatus.DRAFT })
  status!: ExamStatus;

  @Column({ default: 60 })
  duration!: number;

  @Column({ default: 50 })
  passingScore!: number;

  @Column({ default: true })
  shuffleQuestions!: boolean;

  @Column({ default: true })
  shuffleOptions!: boolean;

  @Column({ default: true })
  allowBackNavigation!: boolean;

  @Column({ default: true })
  showResults!: boolean;

  @Column({ default: false })
  showCorrectAnswers!: boolean;

  @Column({ default: 1 })
  maxAttempts!: number;

  @Column({ default: false })
  adaptiveMode!: boolean;

  @Column({ type: 'jsonb', nullable: true })
  proctorConfig!: Record<string, unknown> | null;

  @Column({ nullable: true, type: 'int' })
  version!: number | null;

  @Column({ nullable: true, type: 'varchar' })
  parentExamId!: string | null;

  @Column({ default: 0 })
  questionCount!: number;

  @Column({ default: 0 })
  totalPoints!: number;
}
