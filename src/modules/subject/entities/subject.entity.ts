import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('subjects')
export class Subject extends BaseEntity {
  @Column()
  name!: string;

  @Column({ nullable: true, type: 'varchar' })
  description!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  teacherId!: string | null;

  @Column({ default: true })
  isActive!: boolean;
}
