import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('exam_assignments')
export class ExamAssignment extends BaseEntity {
  @Column()
  examId!: string;

  @Column()
  targetType!: string;

  @Column({ nullable: true, type: 'varchar' })
  classId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  studentId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  courseId!: string | null;

  @Column({ type: 'timestamptz' })
  startDate!: Date;

  @Column({ type: 'timestamptz' })
  endDate!: Date;
}
