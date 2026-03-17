import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('attendance_records')
export class AttendanceRecord extends BaseEntity {
  @Column()
  classId!: string;

  @Column()
  studentId!: string;

  @Column()
  studentName!: string;

  @Column({ length: 10 })
  date!: string; // "YYYY-MM-DD"

  @Column({ default: 'PRESENT' })
  status!: string; // PRESENT | ABSENT | LATE | EXCUSED

  @Column({ nullable: true, type: 'varchar' })
  note!: string | null;

  @Column()
  teacherId!: string;
}
