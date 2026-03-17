import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { User } from '../../users/user.entity';

@Entity('refresh_tokens')
export class RefreshToken extends BaseEntity {
  @Column({ unique: true })
  token!: string;

  @Column()
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ default: false })
  isRevoked!: boolean;

  // Legacy — kept for backward compat with old tokens
  @Column({ nullable: true, type: 'varchar' })
  deviceInfo!: string | null;

  // ── Detailed device info ──────────────────────────────────────────────────
  @Column({ name: 'device_name', nullable: true, type: 'varchar' })
  deviceName!: string | null;

  @Column({ name: 'browser_name', nullable: true, type: 'varchar' })
  browserName!: string | null;

  @Column({ name: 'browser_version', nullable: true, type: 'varchar' })
  browserVersion!: string | null;

  @Column({ name: 'os_name', nullable: true, type: 'varchar' })
  osName!: string | null;

  @Column({ name: 'os_version', nullable: true, type: 'varchar' })
  osVersion!: string | null;

  @Column({ name: 'device_type', nullable: true, type: 'varchar' })
  deviceType!: string | null;

  @Column({ name: 'ip_address', nullable: true, type: 'varchar' })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', nullable: true, type: 'text' })
  userAgent!: string | null;

  @Column({ name: 'last_active', nullable: true, type: 'timestamptz' })
  lastActive!: Date | null;
}
