import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { Difficulty, QuestionType } from '../../../shared/types/enums';

interface QuestionOption {
  id: string;
  text: string;
  isCorrect?: boolean;
}

@Entity('questions')
export class Question extends BaseEntity {
  @Column({ nullable: true, type: 'varchar' })
  questionBankId!: string | null;

  @Column()
  teacherId!: string;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ type: 'enum', enum: QuestionType })
  type!: QuestionType;

  @Column({ type: 'enum', enum: Difficulty })
  difficulty!: Difficulty;

  @Column({ type: 'text' })
  text!: string;

  @Column({ default: 10 })
  points!: number;

  @Column({ type: 'jsonb', default: '[]' })
  options!: QuestionOption[];

  @Column({ type: 'jsonb', default: '{}' })
  correctAnswer!: Record<string, unknown>;

  @Column({ nullable: true, type: 'varchar' })
  explanation!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  hint!: string | null;

  @Column({ type: 'text', array: true, default: '{}' })
  tags!: string[];

  @Column({ nullable: true, type: 'varchar' })
  subject!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  topic!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  source!: string | null;

  @Column({ default: false })
  isFavorite!: boolean;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ default: 0 })
  usageCount!: number;

  @Column({ type: 'float', nullable: true })
  correctRate!: number | null;
}
