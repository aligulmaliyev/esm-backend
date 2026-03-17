import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

export interface ConversationParticipant {
  userId: string;
  name: string;
  role: string;
  avatarInitials: string;
  phone?: string | null;
  email?: string | null;
}

export interface LastMessageSnapshot {
  text: string;
  senderId: string;
  createdAt: string;
}

@Entity('conversations')
export class Conversation extends BaseEntity {
  @Column({ type: 'jsonb', default: '[]' })
  participants!: ConversationParticipant[];
  @Column({ type: 'text', array: true, default: '{}' })
  sharedClasses!: string[];
  @Column({ nullable: true, type: 'varchar' }) subject!: string | null;
  @Column({ type: 'text', array: true, default: '{}' })
  pinnedMessageIds!: string[];
  @Column({ nullable: true, type: 'jsonb' }) studentInfo!: Record<
    string,
    unknown
  > | null;
  @Column({ nullable: true, type: 'jsonb' })
  lastMessage!: LastMessageSnapshot | null;
  @Column({ nullable: true, type: 'timestamptz' }) lastMessageAt!: Date | null;
}
