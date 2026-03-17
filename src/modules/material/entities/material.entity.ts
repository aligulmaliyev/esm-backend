import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { User } from '../../../users/user.entity';
import { MaterialCategoryEntity } from './material-category.entity';

/** Kept for backward-compat (seed slug mapping). Not stored as a DB column anymore. */
export enum MaterialCategory {
  LECTURE_SLIDES = 'LECTURE_SLIDES',
  READING = 'READING',
  CODE_EXAMPLE = 'CODE_EXAMPLE',
  EXTERNAL_RESOURCE = 'EXTERNAL_RESOURCE',
  TEMPLATE = 'TEMPLATE',
  EXAM_PREP = 'EXAM_PREP',
  OTHER = 'OTHER',
}

export enum MaterialFileType {
  PDF = 'PDF',
  DOCX = 'DOCX',
  PPTX = 'PPTX',
  XLSX = 'XLSX',
  IMAGE = 'IMAGE',
  AUDIO = 'AUDIO',
  ZIP = 'ZIP',
  LINK = 'LINK',
}

export interface MaterialVersion {
  version: number;
  fileName: string;
  fileSize: number;
  fileUrl: string;
  note?: string;
  uploadedAt: string;
}

@Entity('materials')
export class Material extends BaseEntity {
  @Column({ nullable: true, type: 'varchar' }) teacherId!: string | null;
  @Column({ nullable: true, type: 'varchar' }) teacherName!: string | null;
  @Column({ nullable: true, type: 'varchar' }) organizationId!: string | null;

  /** Loaded via leftJoinAndSelect in read queries — null otherwise */
  @ManyToOne(() => User, { nullable: true, eager: false })
  @JoinColumn({ name: 'teacher_id' })
  teacher!: User | null;

  @Column() title!: string;
  @Column({ nullable: true, type: 'text' }) description!: string | null;

  @Column({ nullable: true, type: 'varchar' }) categoryId!: string | null;

  @ManyToOne(() => MaterialCategoryEntity, { nullable: true, eager: false })
  @JoinColumn({ name: 'category_id' })
  categoryEntity!: MaterialCategoryEntity | null;

  @Column({ type: 'varchar', nullable: true })
  fileType!: MaterialFileType | null;

  // ── File ──────────────────────────────────────────────────────────────────
  @Column({ nullable: true, type: 'varchar' }) fileUrl!: string | null;
  @Column({ nullable: true, type: 'varchar' }) fileKey!: string | null;
  @Column({ nullable: true, type: 'varchar' }) fileName!: string | null;
  @Column({ nullable: true, type: 'int' }) fileSize!: number | null;
  @Column({ nullable: true, type: 'varchar' }) mimeType!: string | null;
  @Column({ nullable: true, type: 'varchar' }) thumbnailUrl!: string | null;

  // ── Link ──────────────────────────────────────────────────────────────────
  @Column({ nullable: true, type: 'varchar' }) linkUrl!: string | null;
  @Column({ nullable: true, type: 'text' }) linkDescription!: string | null;

  // ── Relations ─────────────────────────────────────────────────────────────
  @Column({ type: 'text', array: true, default: '{}' }) classIds!: string[];
  @Column({ type: 'text', array: true, default: '{}' }) studentIds!: string[];
  @Column({ default: false }) isOrganizationWide!: boolean;
  @Column({ type: 'text', array: true, default: '{}' }) bookmarkedBy!: string[];

  // ── Status ────────────────────────────────────────────────────────────────
  @Column({ default: true }) isPublished!: boolean;
  @Column({ default: false }) isPinned!: boolean;

  // ── Analytics ─────────────────────────────────────────────────────────────
  @Column({ type: 'int', default: 0 }) viewCount!: number;
  @Column({ type: 'int', default: 0 }) downloadCount!: number;
  @Column({ type: 'int', default: 0 }) bookmarkCount!: number;

  // ── Versioning ────────────────────────────────────────────────────────────
  @Column({ type: 'int', default: 1 }) version!: number;

  /** DB column kept as "versions" for backward compat; TS property = versionHistory */
  @Column({ name: 'versions', type: 'jsonb', default: '[]' })
  versionHistory!: MaterialVersion[];
}
