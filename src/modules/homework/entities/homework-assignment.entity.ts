import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface AssignmentTarget {
  type: 'class' | 'student';
  id: string;
  name?: string;
}

@Entity('homework_assignments')
export class HomeworkAssignment extends BaseEntity {
  @Column() homeworkId!: string;
  @Column({ type: 'text', array: true, default: '{}' }) classIds!: string[];
  @Column({ type: 'text', array: true, default: '{}' }) classNames!: string[];
  @Column({ type: 'text', array: true, default: '{}' }) studentIds!: string[];
  @Column({ type: 'jsonb', default: '[]' })
  assignmentTargets!: AssignmentTarget[];
  @Column({ type: 'timestamptz', nullable: true }) assignedDate!: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) dueDate!: Date | null;
  @Column({ type: 'int', default: 0 }) totalCount!: number;
  @Column({ type: 'int', default: 0 }) submittedCount!: number;
  @Column({ type: 'int', default: 0 }) gradedCount!: number;
  @Column() assignedBy!: string;
  @Column({ default: 'ACTIVE' }) status!: string;
}
