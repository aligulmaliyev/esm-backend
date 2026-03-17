import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('parents')
export class Parent extends BaseEntity {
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

  @Column({ type: 'text', array: true, default: '{}' })
  childrenIds!: string[];

  @Column({ nullable: true, type: 'varchar' })
  teacherId!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  organizationId!: string | null;

  @Column({ default: true })
  isActive!: boolean;
}
