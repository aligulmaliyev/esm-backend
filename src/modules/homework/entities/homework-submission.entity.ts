import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface SubmissionFile {
  id: string;
  fileName: string;
  fileUrl: string;
  fileKey?: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
}

interface SubmissionVersion {
  version: number;
  textContent?: string | null;
  files: SubmissionFile[];
  submittedAt: string;
}

@Entity('homework_submissions')
export class HomeworkSubmission extends BaseEntity {
  @Column() homeworkId!: string;
  @Column({ nullable: true, type: 'varchar' }) assignmentId!: string | null;
  @Column() homeworkTitle!: string;
  @Column() studentId!: string;
  @Column() studentName!: string;
  @Column({ nullable: true, type: 'varchar' }) studentNumber!: string | null;
  @Column({ nullable: true, type: 'text' }) textContent!: string | null;
  @Column({ type: 'jsonb', default: '[]' }) files!: SubmissionFile[];
  @Column({ type: 'int', default: 1 }) version!: number;
  @Column({ type: 'jsonb', default: '[]' }) versions!: SubmissionVersion[];
  @Column({ default: 'SUBMITTED' }) status!: string;
  @Column({ default: false }) isLate!: boolean;
  @Column({ type: 'int', default: 0 }) lateDays!: number;
  @Column({ nullable: true, type: 'float' }) score!: number | null;
  @Column({ type: 'int', default: 100 }) maxScore!: number;
  @Column({ nullable: true, type: 'text' }) feedback!: string | null;
  @Column({ nullable: true, type: 'timestamptz' }) submittedAt!: Date | null;
  @Column({ nullable: true, type: 'timestamptz' }) gradedAt!: Date | null;
}
