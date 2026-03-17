import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('students')
export class Student extends BaseEntity {
  @Column()
  userId!: string;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ unique: true })
  email!: string;

  @Column({ nullable: true, type: 'varchar' })
  phone!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  classId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  className!: string | null;

  /** Date the student was enrolled into their current class. NULL = legacy (treat as always enrolled). */
  @Column({ nullable: true, type: 'date' })
  classEnrolledAt!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  teacherId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  parentId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  studentNumber!: string | null;

  @Column({ default: true })
  isActive!: boolean;
}
