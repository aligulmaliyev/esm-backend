import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('permission_requests')
export class PermissionRequest extends BaseEntity {
  @Column() studentId!: string;
  @Column() studentName!: string;
  @Column() classId!: string;
  @Column() className!: string;
  @Column() teacherId!: string;
  @Column({ length: 10 }) date!: string;
  @Column({ nullable: true, type: 'varchar' }) timetableEntryId!: string | null;
  @Column({ nullable: true, type: 'varchar' }) lessonTime!: string | null;
  @Column({ default: 'ABSENT' }) type!: string;
  @Column({ nullable: true, type: 'int' }) estimatedLateMinutes!: number | null;
  @Column({ default: 'OTHER' }) reason!: string;
  @Column({ nullable: true, type: 'text' }) reasonText!: string | null;
  @Column({ nullable: true, type: 'text' }) additionalNote!: string | null;
  @Column({ default: 'student' }) createdBy!: string;
  @Column() createdByName!: string;
  @Column({ default: 'PENDING' }) parentApproval!: string;
  @Column({ nullable: true, type: 'varchar' }) parentApprovalBy!: string | null;
  @Column({ nullable: true, type: 'timestamptz' })
  parentApprovalAt!: Date | null;
  @Column({ nullable: true, type: 'text' }) parentNote!: string | null;
  @Column({ default: 'PENDING' }) status!: string;
  @Column({ nullable: true, type: 'varchar' }) reviewedBy!: string | null;
  @Column({ nullable: true, type: 'timestamptz' }) reviewedAt!: Date | null;
  @Column({ nullable: true, type: 'text' }) rejectionReason!: string | null;
  @Column({ default: false }) appliedToAttendance!: boolean;
}
