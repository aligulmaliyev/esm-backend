import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  Conversation,
  ConversationParticipant,
  LastMessageSnapshot,
} from './entities/conversation.entity';
import {
  Message,
  MessageAttachment,
  ReadByEntry,
} from './entities/message.entity';
import { User } from '../../users/user.entity';
import { CreateConversationDto } from './dto/message.dto';
import { Role } from '../../shared/types/enums';

@Injectable()
export class MessageService {
  constructor(
    @InjectRepository(Conversation) private convRepo: Repository<Conversation>,
    @InjectRepository(Message) private msgRepo: Repository<Message>,
    @InjectRepository(User) private userRepo: Repository<User>,
  ) {}

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private buildParticipant(user: User): ConversationParticipant {
    return {
      userId: user.id,
      name: `${user.firstName} ${user.lastName}`,
      role: user.role,
      avatarInitials:
        `${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase(),
      phone: user.phone ?? null,
      email: user.email,
    };
  }

  private isReadByUser(readBy: ReadByEntry[], userId: string): boolean {
    return readBy.some((entry) => entry.userId === userId);
  }

  private mapMessage(
    msg: Message,
    currentUserId: string,
  ): Record<string, unknown> {
    return {
      id: msg.id,
      conversationId: msg.conversationId,
      senderId: msg.senderId,
      text: msg.text,
      isPinned: msg.isPinned,
      attachments: msg.attachments ?? [],
      isRead: this.isReadByUser(msg.readBy, currentUserId),
      readAt:
        msg.readBy.find((r) => r.userId === currentUserId)?.readAt ?? null,
      createdAt: msg.createdAt,
    };
  }

  private async convParticipantIds(conversationId: string): Promise<string[]> {
    const conv = await this.convRepo.findOne({ where: { id: conversationId } });
    return (conv?.participants ?? []).map((participant) => participant.userId);
  }

  // ── Gateway helpers ───────────────────────────────────────────────────────────

  /** Used by MessageGateway to get participant IDs for notifications */
  async getConversationParticipantIds(
    conversationId: string,
  ): Promise<string[]> {
    return this.convParticipantIds(conversationId);
  }

  /** Used by MessageGateway to join user into their conversation rooms on connect */
  async getUserConversationIds(userId: string): Promise<string[]> {
    const conversations = await this.convRepo
      .createQueryBuilder('conversation')
      .where(`conversation.participants @> :participant::jsonb`, {
        participant: JSON.stringify([{ userId }]),
      })
      .select('conversation.id')
      .getMany();
    return conversations.map((conversation) => conversation.id);
  }

  /** Used by MessageGateway to create a message via WebSocket */
  async createMessage(data: {
    conversationId: string;
    senderId: string;
    content: string;
    attachments?: MessageAttachment[];
  }): Promise<Message> {
    const now = new Date();
    const message = await this.msgRepo.save(
      this.msgRepo.create({
        conversationId: data.conversationId,
        senderId: data.senderId,
        text: data.content,
        attachments: data.attachments ?? [],
        isPinned: false,
        readBy: [{ userId: data.senderId, readAt: now.toISOString() }],
      }),
    );

    const lastMessage: LastMessageSnapshot = {
      text: data.content.substring(0, 100),
      senderId: data.senderId,
      createdAt: now.toISOString(),
    };
    await this.convRepo.update(data.conversationId, {
      lastMessage,
      lastMessageAt: now,
    });

    return message;
  }

  /** Used by MessageGateway to mark multiple messages as read */
  async markMessagesRead(messageIds: string[], userId: string): Promise<void> {
    if (!messageIds.length) return;
    const messages = await this.msgRepo.find({ where: { id: In(messageIds) } });
    const now = new Date().toISOString();
    for (const msg of messages) {
      if (!this.isReadByUser(msg.readBy, userId)) {
        msg.readBy = [...msg.readBy, { userId, readAt: now }];
        await this.msgRepo.save(msg);
      }
    }
  }

  // ── REST endpoints ────────────────────────────────────────────────────────────

  async getConversations(user: User) {
    const convs = await this.convRepo
      .createQueryBuilder('conversation')
      .where(`conversation.participants @> :participant::jsonb`, {
        participant: JSON.stringify([{ userId: user.id }]),
      })
      .orderBy('conversation.last_message_at', 'DESC', 'NULLS LAST')
      .getMany();

    const data = await Promise.all(
      convs.map(async (conv) => {
        const unreadCount = await this.msgRepo
          .createQueryBuilder('message')
          .where('message.conversation_id = :cid', { cid: conv.id })
          .andWhere(`NOT (message.read_by @> :entry::jsonb)`, {
            entry: JSON.stringify([{ userId: user.id }]),
          })
          .andWhere('message.sender_id != :uid', { uid: user.id })
          .getCount();

        return {
          id: conv.id,
          participants: conv.participants,
          sharedClasses: conv.sharedClasses,
          subject: conv.subject,
          pinnedMessageIds: conv.pinnedMessageIds,
          studentInfo: conv.studentInfo,
          lastMessage: conv.lastMessage,
          unreadCount,
          updatedAt: conv.updatedAt,
        };
      }),
    );

    return { data };
  }

  async getConversationDetail(id: string, user: User, page = 1, limit = 50) {
    const conv = await this.convRepo.findOne({ where: { id } });
    if (!conv) throw new NotFoundException('Söhbət tapılmadı');

    const [messages, total] = await this.msgRepo
      .createQueryBuilder('message')
      .where('message.conversation_id = :cid', { cid: id })
      .orderBy('message.created_at', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: {
        id: conv.id,
        participants: conv.participants,
        sharedClasses: conv.sharedClasses,
        subject: conv.subject,
        pinnedMessageIds: conv.pinnedMessageIds,
        studentInfo: conv.studentInfo,
        lastMessage: conv.lastMessage,
        unreadCount: 0,
        updatedAt: conv.updatedAt,
        messages: messages.map((message) => this.mapMessage(message, user.id)),
      },
      meta: {
        total,
        page,
        perPage: limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    };
  }

  /** Alias kept for controller backward compat */
  async getConversation(id: string, user: User) {
    return this.getConversationDetail(id, user);
  }

  async createConversation(dto: CreateConversationDto, user: User) {
    const participantIds = dto.participantIds?.length
      ? dto.participantIds
      : dto.participantId
        ? [dto.participantId]
        : [];

    const participantUsers = participantIds.length
      ? await this.userRepo.find({ where: { id: In(participantIds) } })
      : [];

    if (participantUsers.length !== participantIds.length) {
      throw new NotFoundException('Bir və ya bir neçə istifadəçi tapılmadı');
    }

    // Check existing 1:1 conversation
    if (participantIds.length === 1) {
      const existing = await this.convRepo
        .createQueryBuilder('conversation')
        .where(`conversation.participants @> :p1::jsonb`, {
          p1: JSON.stringify([{ userId: user.id }]),
        })
        .andWhere(`conversation.participants @> :p2::jsonb`, {
          p2: JSON.stringify([{ userId: participantIds[0] }]),
        })
        .getOne();
      if (existing) {
        return this.getConversationDetail(existing.id, user);
      }
    }

    const messageText = dto.text ?? dto.message ?? '';
    const now = new Date();

    const allParticipants: ConversationParticipant[] = [
      this.buildParticipant(user),
      ...participantUsers.map((participantUser) =>
        this.buildParticipant(participantUser),
      ),
    ];

    const conv = await this.convRepo.save(
      this.convRepo.create({
        participants: allParticipants,
        sharedClasses: [],
        subject: dto.subject ?? null,
        pinnedMessageIds: [],
        studentInfo: null,
        lastMessage: messageText
          ? {
              text: messageText.substring(0, 100),
              senderId: user.id,
              createdAt: now.toISOString(),
            }
          : null,
        lastMessageAt: messageText ? now : null,
      }),
    );

    if (messageText) {
      await this.msgRepo.save(
        this.msgRepo.create({
          conversationId: conv.id,
          senderId: user.id,
          text: messageText,
          attachments: [],
          isPinned: false,
          readBy: [{ userId: user.id, readAt: now.toISOString() }],
        }),
      );
    }

    return this.getConversationDetail(conv.id, user);
  }

  async getContacts(user: User, search?: string) {
    let contacts: User[] = [];
    if (user.role === Role.PARENT) {
      contacts = await this.userRepo.find({
        where: { role: Role.TEACHER, isActive: true },
      });
    } else if (user.role === Role.TEACHER) {
      const where = user.organizationId
        ? [
            {
              role: Role.PARENT,
              organizationId: user.organizationId,
              isActive: true as const,
            },
          ]
        : [{ role: Role.PARENT, isActive: true as const }];
      contacts = await this.userRepo.find({ where });
    } else if (user.role === Role.COURSE) {
      contacts = await this.userRepo.find({
        where: { organizationId: user.organizationId, isActive: true },
      });
    }

    let data = contacts.map((contact) => ({
      userId: contact.id,
      name: `${contact.firstName} ${contact.lastName}`,
      role: contact.role,
      avatarInitials:
        `${contact.firstName[0] ?? ''}${contact.lastName[0] ?? ''}`.toUpperCase(),
    }));

    if (search) {
      const lower = search.toLowerCase();
      data = data.filter((contact) =>
        contact.name.toLowerCase().includes(lower),
      );
    }

    return { data };
  }

  async getMessages(conversationId: string, user: User, page = 1, limit = 50) {
    const [messages, total] = await this.msgRepo
      .createQueryBuilder('message')
      .where('message.conversation_id = :cid', { cid: conversationId })
      .orderBy('message.created_at', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: messages.map((message) => this.mapMessage(message, user.id)),
      meta: {
        total,
        page,
        perPage: limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    };
  }

  async togglePinMessage(messageId: string) {
    const msg = await this.msgRepo.findOne({ where: { id: messageId } });
    if (!msg) throw new NotFoundException('Mesaj tapılmadı');

    msg.isPinned = !msg.isPinned;
    const saved = await this.msgRepo.save(msg);

    // Sync pinnedMessageIds on the conversation
    const conv = await this.convRepo.findOne({
      where: { id: msg.conversationId },
    });
    if (conv) {
      conv.pinnedMessageIds = saved.isPinned
        ? [...new Set([...conv.pinnedMessageIds, messageId])]
        : conv.pinnedMessageIds.filter((id) => id !== messageId);
      await this.convRepo.save(conv);
    }

    return { data: saved };
  }

  async getFiles(conversationId: string) {
    const messages = await this.msgRepo
      .createQueryBuilder('message')
      .where('message.conversation_id = :cid', { cid: conversationId })
      .andWhere(`jsonb_array_length(message.attachments) > 0`)
      .orderBy('message.created_at', 'DESC')
      .getMany();

    const data = messages.flatMap((message) =>
      message.attachments.map((attachment) => ({
        ...attachment,
        messageId: message.id,
        createdAt: message.createdAt,
      })),
    );
    return { data };
  }
}
