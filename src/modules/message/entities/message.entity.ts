import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

export interface ReadByEntry {
  userId: string;
  readAt: string;
}

export interface MessageAttachment {
  url: string;
  name: string;
  size: string;
  mimeType: string;
}

@Entity('messages')
export class Message extends BaseEntity {
  @Column() conversationId!: string;
  @Column() senderId!: string;
  @Column({ type: 'text' }) text!: string;
  @Column({ default: false }) isPinned!: boolean;
  @Column({ type: 'jsonb', default: '[]' }) readBy!: ReadByEntry[];
  @Column({ type: 'jsonb', default: '[]' }) attachments!: MessageAttachment[];
}
