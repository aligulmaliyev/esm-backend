import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('student_class_history')
export class StudentClassHistory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'student_id', type: 'varchar' })
  studentId!: string;

  @Column({ name: 'class_id', type: 'varchar' })
  classId!: string;

  @Column({ name: 'class_name' })
  className!: string;

  @Column({ name: 'teacher_name', nullable: true, type: 'varchar' })
  teacherName!: string | null;

  @Column({ name: 'start_date', type: 'date' })
  startDate!: Date;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate!: Date | null;

  @Column({ nullable: true, type: 'varchar' })
  reason!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
