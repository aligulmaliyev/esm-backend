import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('material_categories')
export class MaterialCategoryEntity extends BaseEntity {
  @Column() name!: string;
  @Column({ unique: true }) slug!: string;
  @Column({ nullable: true, type: 'varchar' }) icon!: string | null;
  @Column({ default: '#6B7280' }) color!: string;
  @Column({ nullable: true, type: 'varchar' }) teacherId!: string | null;
  @Column({ nullable: true, type: 'varchar' }) organizationId!: string | null;
  @Column({ default: false }) isSystem!: boolean;
  @Column({ default: 0 }) sortOrder!: number;
}
