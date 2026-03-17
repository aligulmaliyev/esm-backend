import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';
import { NotificationType } from '../../../shared/types/enums';

@Entity('notifications')
export class Notification extends BaseEntity {
  @Column()
  userId!: string;

  @Column({ default: NotificationType.SYSTEM_UPDATE })
  type!: string;

  @Column()
  title!: string;

  @Column({ type: 'text' })
  message!: string;

  @Column({ default: false })
  isRead!: boolean;

  @Column({ type: 'jsonb', default: '{}' })
  metadata!: Record<string, unknown>;

  @Column({ name: 'action_url', nullable: true, type: 'text' })
  actionUrl!: string | null;
}
