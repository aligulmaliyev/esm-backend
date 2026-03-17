import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../common/base.entity';
import { Role, AppModule } from '../shared/types/enums';
import { Organization } from '../organizations/organization.entity';

@Entity('users')
export class User extends BaseEntity {
  @Index({ unique: true })
  @Column()
  email!: string;

  @Column()
  passwordHash!: string;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ nullable: true })
  phone?: string;

  @Column({ type: 'enum', enum: Role })
  role!: Role;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ default: false })
  isIndependent!: boolean;

  @Column({ nullable: true })
  organizationId?: string;

  @ManyToOne(() => Organization, { nullable: true, eager: false })
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ nullable: true, type: 'varchar' })
  resetPasswordCode!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resetPasswordExpiry!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  // Set for accounts created with a temporary password; cleared when the user changes it
  @Column({ default: false })
  mustChangePassword!: boolean;

  @Column({ nullable: true, type: 'varchar' })
  avatarUrl?: string;

  @Column({ nullable: true, type: 'varchar' })
  avatarKey?: string;

  @Column({ nullable: true, type: 'text' })
  bio?: string;

  @Column({ type: 'text', array: true, default: '{}' })
  subjects!: string[];

  @Column({ nullable: true, type: 'int' })
  experienceYears?: number;

  @Column({ type: 'text', array: true, default: '{}', nullable: true })
  enabledModules?: AppModule[];

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  settings!: {
    appearance?: {
      theme?: 'dark' | 'light' | 'system';
      language?: 'az' | 'en' | 'ru';
      compactMode?: boolean;
    };
    notifications?: Record<string, boolean>;
  } | null;
}
