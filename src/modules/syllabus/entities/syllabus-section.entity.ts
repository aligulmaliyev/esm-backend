import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('syllabus_sections')
export class SyllabusSection extends BaseEntity {
  @Column()
  classId!: string;

  @Column({ type: 'int', default: 0 })
  order!: number;

  @Column()
  title!: string;

  @Column({ nullable: true, type: 'text' })
  description!: string | null;

  @Column({ type: 'text', array: true, default: '{}' })
  topics!: string[];

  @Column({ nullable: true, type: 'text' })
  objectives!: string | null;

  @Column({ default: 'upcoming' })
  status!: string; // "completed" | "current" | "upcoming"

  @Column({ type: 'text', array: true, default: '{}' })
  linkedMaterialIds!: string[];

  @Column({ type: 'text', array: true, default: '{}' })
  linkedMaterialTitles!: string[];

  @Column({ nullable: true, type: 'varchar' })
  linkedExamId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  linkedExamTitle!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  linkedHomeworkId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  linkedHomeworkTitle!: string | null;
}
