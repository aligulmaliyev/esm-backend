import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('homework_templates')
export class HomeworkTemplate extends BaseEntity {
  @Column() teacherId!: string;
  @Column() name!: string;
  @Column() title!: string;
  @Column({ type: 'text', default: '' }) description!: string;
  @Column({ nullable: true, type: 'varchar' }) subject!: string | null;
  @Column({ default: 'BOTH' }) submissionType!: string;
  @Column({ type: 'int', default: 100 }) maxScore!: number;
  @Column({ default: true }) allowLate!: boolean;
  @Column({ type: 'int', default: 0 }) latePenalty!: number;
  @Column({ nullable: true, type: 'varchar' }) difficulty!: string | null;
  @Column({ type: 'timestamptz' }) savedAt!: Date;
}
