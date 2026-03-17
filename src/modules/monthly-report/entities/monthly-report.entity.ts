import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface GradeEntry {
  title: string;
  type: 'exam' | 'homework';
  score: number;
  maxScore: number;
  submitted: boolean;
}

@Entity('monthly_reports')
export class MonthlyReport extends BaseEntity {
  @Column()
  classId!: string;

  @Column()
  className!: string;

  @Column()
  studentId!: string;

  @Column()
  studentName!: string;

  @Column({ type: 'int' })
  month!: number;

  @Column({ type: 'int' })
  year!: number;

  @Column({ type: 'int', default: 0 })
  attendanceTotal!: number;

  @Column({ type: 'int', default: 0 })
  attendancePresent!: number;

  @Column({ type: 'float', default: 0 })
  attendanceRate!: number;

  @Column({ type: 'jsonb', default: '[]' })
  grades!: GradeEntry[];

  @Column({ type: 'float', default: 0 })
  averageScore!: number;

  @Column({ type: 'text', array: true, default: '{}' })
  topics!: string[];

  @Column({ type: 'text', default: '' })
  teacherComment!: string;

  @Column({ default: 'draft' })
  status!: string; // "draft" | "sent"

  @Column({ nullable: true, type: 'timestamptz' })
  sentAt!: Date | null;
}
