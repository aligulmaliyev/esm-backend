import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { Question } from '../../question-bank/entities/question.entity';

@Entity('exam_questions')
export class ExamQuestion extends BaseEntity {
  @Column()
  examId!: string;

  @Column()
  questionId!: string;

  @Column({ default: 0 })
  order!: number;

  @Column({ default: 10 })
  points!: number;

  @ManyToOne(() => Question, { eager: true, nullable: true })
  @JoinColumn({ name: 'question_id' })
  question!: Question;
}
