import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

@Entity('audit_logs')
export class AuditLog extends BaseEntity {
  @Column()
  userId!: string;

  @Column()
  userName!: string;

  @Column()
  action!: string; // created | updated | deleted | activated | deactivated | published | viewed

  @Column()
  resource!: string; // organization | user | class | exam | etc.

  @Column({ nullable: true, type: 'varchar' })
  resourceId!: string | null;

  @Column({ nullable: true, type: 'text' })
  details!: string | null;

  @Column({ nullable: true, type: 'varchar' })
  ip!: string | null;
}
