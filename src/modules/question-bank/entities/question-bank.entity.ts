import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('question_banks')
export class QuestionBank extends BaseEntity {
  @Column()
  name!: string;

  @Column({ nullable: true, type: 'varchar' })
  subject!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  description!: string | null;

  @Column({ default: '#3B82F6' })
  color!: string;

  @Column({ nullable: true, type: 'varchar' })
  icon!: string | null;

  @Column()
  teacherId!: string;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ type: 'text', array: true, default: '{}' })
  tags!: string[];

  @Column({ default: false })
  isShared!: boolean;

  @Column({ default: 0 })
  questionCount!: number;
}
