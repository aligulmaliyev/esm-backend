import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../common/base.entity';
import { AppModule } from '../shared/types/enums';
import type { TeacherModuleRestriction } from '../shared/types/auth.types';

@Entity('organizations')
export class Organization extends BaseEntity {
  @Column()
  name!: string;

  @Column({ nullable: true })
  description?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ default: true })
  isActive!: boolean;

  @Column({
    type: 'text',
    array: true,
    default: '{}',
  })
  enabledModules!: AppModule[];

  @Column({
    type: 'jsonb',
    default: '[]',
  })
  teacherRestrictions!: TeacherModuleRestriction[];

  @Column({
    type: 'jsonb',
    nullable: true,
    default: '{}',
  })
  settings!: {
    branding?: {
      primaryColor?: string;
      accentColor?: string;
      logoText?: string;
      loginMessage?: string;
      logoUrl?: string;
      logoKey?: string;
    };
  } | null;
}
