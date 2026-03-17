import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { MessageService } from './message.service';
import { NotificationService } from '../notification/notification.service';
import { NotificationType } from '../../shared/types/enums';

@WebSocketGateway({
  namespace: '/messages',
  cors: {
    origin: process.env['APP_CORS_ORIGIN'] || 'http://localhost:5173',
    credentials: true,
  },
})
export class MessageGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  // userId → Set<socketId>
  private userSockets = new Map<string, Set<string>>();

  constructor(
    private jwtService: JwtService,
    private messageService: MessageService,
    private notificationService: NotificationService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth as Record<string, string>)?.token ||
        (client.handshake.query?.token as string);
      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify<{ sub: string; role: string }>(
        token,
      );
      const userId = payload.sub;
      (client.data as Record<string, string>).userId = userId;

      if (!this.userSockets.has(userId)) {
        this.userSockets.set(userId, new Set());
      }
      this.userSockets.get(userId)!.add(client.id);

      // Personal room for direct pushes
      await client.join(`user:${userId}`);

      // Join all existing conversation rooms
      const convIds = await this.messageService.getUserConversationIds(userId);
      for (const convId of convIds) {
        await client.join(`conv:${convId}`);
      }

      this.broadcastOnlineStatus(userId, true);
      console.log(`WS /messages connected: ${userId} (${client.id})`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const userId = (client.data as Record<string, string>).userId;
    if (!userId) return;

    const sockets = this.userSockets.get(userId);
    if (sockets) {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.userSockets.delete(userId);
        this.broadcastOnlineStatus(userId, false);
      }
    }
    console.log(`WS /messages disconnected: ${userId} (${client.id})`);
  }

  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      conversationId: string;
      content: string;
      attachments?: Array<{
        url: string;
        name: string;
        size: string;
        mimeType: string;
      }>;
    },
  ) {
    const userId = (client.data as Record<string, string>).userId;
    const message = await this.messageService.createMessage({
      conversationId: body.conversationId,
      senderId: userId,
      content: body.content,
      attachments: body.attachments,
    });

    // Emit frontend-shaped message
    const emitted = {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      text: message.text,
      isPinned: message.isPinned,
      attachments: message.attachments ?? [],
      isRead: false,
      readAt: null,
      createdAt: message.createdAt,
    };
    this.server.to(`conv:${body.conversationId}`).emit('new_message', emitted);

    // Notify other participants
    const participantIds =
      await this.messageService.getConversationParticipantIds(
        body.conversationId,
      );
    const preview =
      body.content.length > 60
        ? `${body.content.substring(0, 60)}…`
        : body.content;
    for (const participantId of participantIds) {
      if (participantId !== userId) {
        void this.notificationService.create({
          userId: participantId,
          type: NotificationType.NEW_MESSAGE,
          title: 'Yeni mesaj',
          message: preview,
          metadata: { conversationId: body.conversationId, senderId: userId },
          actionUrl: `/messages/${body.conversationId}`,
        });
      }
    }

    return { data: emitted };
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    const userId = (client.data as Record<string, string>).userId;
    client.to(`conv:${body.conversationId}`).emit('user_typing', {
      conversationId: body.conversationId,
      userId,
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage('stop_typing')
  handleStopTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    const userId = (client.data as Record<string, string>).userId;
    client.to(`conv:${body.conversationId}`).emit('user_stop_typing', {
      conversationId: body.conversationId,
      userId,
    });
  }

  @SubscribeMessage('mark_read')
  async handleMarkRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string; messageIds: string[] },
  ) {
    const userId = (client.data as Record<string, string>).userId;
    await this.messageService.markMessagesRead(body.messageIds ?? [], userId);

    const readAt = new Date().toISOString();
    this.server.to(`conv:${body.conversationId}`).emit('messages_read', {
      conversationId: body.conversationId,
      messageIds: body.messageIds ?? [],
      readBy: userId,
      readAt,
    });
  }

  @SubscribeMessage('pin_message')
  async handlePinMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: { conversationId: string; messageId: string; isPinned: boolean },
  ) {
    await this.messageService.togglePinMessage(body.messageId);

    this.server.to(`conv:${body.conversationId}`).emit('message_pinned', {
      conversationId: body.conversationId,
      messageId: body.messageId,
      isPinned: body.isPinned,
    });
  }

  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    await client.join(`conv:${body.conversationId}`);
  }

  private broadcastOnlineStatus(userId: string, isOnline: boolean) {
    this.server.emit('online_status', { userId, isOnline });
  }

  isUserOnline(userId: string): boolean {
    return (
      this.userSockets.has(userId) && this.userSockets.get(userId)!.size > 0
    );
  }

  // Called from message.service when a new conversation is created
  joinUserToConversation(userId: string, conversationId: string) {
    // Use Socket.IO room-to-room join: all sockets in user's personal room join the conv room
    this.server.in(`user:${userId}`).socketsJoin(`conv:${conversationId}`);
  }
}
