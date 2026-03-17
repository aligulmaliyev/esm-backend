import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface Attachment {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
}

interface HomeworkLink {
  id: string;
  title: string;
  url: string;
  type: 'reference' | 'sample' | 'resource';
}

@Entity('homework')
export class Homework extends BaseEntity {
  @Column() teacherId!: string;
  @Column() teacherName!: string;
  @Column() title!: string;
  @Column({ type: 'text', default: '' }) description!: string;
  @Column({ nullable: true, type: 'varchar' }) subject!: string | null;
  @Column({ default: 'BOTH' }) submissionType!: string;
  @Column({ type: 'jsonb', default: '[]' }) attachments!: Attachment[];
  @Column({ type: 'jsonb', default: '[]' }) sampleFiles!: Attachment[];
  @Column({ type: 'jsonb', default: '[]' }) links!: HomeworkLink[];
  @Column({ type: 'text', array: true, default: '{}' })
  linkedMaterialIds!: string[];
  @Column({ type: 'jsonb', default: '[]' })
  linkedMaterials!: {
    materialId: string;
    materialTitle: string;
    materialType: string;
    lessonId: string;
    lessonTitle: string;
    moduleId: string;
    moduleTitle: string;
  }[];
  @Column({ type: 'int', default: 100 }) maxScore!: number;
  @Column({ default: true }) allowLate!: boolean;
  @Column({ type: 'int', default: 0 }) latePenalty!: number;
  @Column({ default: 'ACTIVE' }) status!: string;
  @Column({ nullable: true, type: 'varchar' }) difficulty!: string | null;
  @Column({ default: false }) isImportant!: boolean;
  @Column({ default: false }) autoReminder!: boolean;
  @Column({ nullable: true, type: 'varchar' }) organizationId!: string | null;
}
