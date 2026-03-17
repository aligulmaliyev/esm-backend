import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';
import { User } from '../../users/user.entity';
import { NotificationSseService } from './notification-sse.service';
import { NotificationType } from '../../shared/types/enums';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification) private notifRepo: Repository<Notification>,
    private sseService: NotificationSseService,
  ) {}

  async create(data: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
    actionUrl?: string | null;
  }) {
    const notification = await this.notifRepo.save(
      this.notifRepo.create({
        userId: data.userId,
        type: data.type,
        title: data.title,
        message: data.message,
        metadata: data.metadata ?? {},
        actionUrl: data.actionUrl ?? null,
        isRead: false,
      }),
    );

    this.sseService.sendNotification(data.userId, notification);

    const unreadCount = await this.notifRepo.count({
      where: { userId: data.userId, isRead: false },
    });
    this.sseService.sendBadgeUpdate(data.userId, unreadCount);

    return notification;
  }

  private readonly CATEGORY_TYPES: Record<string, NotificationType[]> = {
    exam: [
      NotificationType.EXAM_ASSIGNED,
      NotificationType.EXAM_DEADLINE,
      NotificationType.EXAM_RESULT,
      NotificationType.LOW_SCORE,
    ],
    homework: [
      NotificationType.HOMEWORK_ASSIGNED,
      NotificationType.HOMEWORK_DEADLINE,
      NotificationType.HOMEWORK_GRADED,
    ],
    material: [
      NotificationType.NEW_MATERIAL,
      NotificationType.MATERIAL_COMMENT,
    ],
    message: [NotificationType.NEW_MESSAGE],
    attendance: [NotificationType.ATTENDANCE_ABSENT],
    system: [NotificationType.SYSTEM_UPDATE],
  };

  async findAll(user: User, page = 1, limit = 20, filter?: string) {
    const qb = this.notifRepo
      .createQueryBuilder('notification')
      .where('notification.user_id = :uid', { uid: user.id });

    if (filter === 'unread') {
      qb.andWhere('notification.is_read = false');
    } else if (filter && filter !== 'all') {
      const types = this.CATEGORY_TYPES[filter];
      if (types && types.length > 0) {
        qb.andWhere('notification.type IN (:...types)', { types });
      }
      // Unknown filter value → return empty (no additional clause needed, just don't add one)
    }

    const [data, total] = await qb
      .orderBy('notification.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const unreadCount = await this.notifRepo.count({
      where: { userId: user.id, isRead: false },
    });

    return {
      data,
      unreadCount,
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

  async getUnreadCount(user: User) {
    const count = await this.notifRepo.count({
      where: { userId: user.id, isRead: false },
    });
    return { data: { count } };
  }

  async markRead(id: string, user: User) {
    const notif = await this.notifRepo.findOne({
      where: { id, userId: user.id },
    });
    if (!notif) throw new NotFoundException('Bildiriş tapılmadı');
    notif.isRead = true;
    const saved = await this.notifRepo.save(notif);

    const unreadCount = await this.notifRepo.count({
      where: { userId: user.id, isRead: false },
    });
    this.sseService.sendBadgeUpdate(user.id, unreadCount);

    return { data: saved };
  }

  async markAllRead(user: User) {
    await this.notifRepo
      .createQueryBuilder()
      .update(Notification)
      .set({ isRead: true })
      .where('user_id = :uid', { uid: user.id })
      .andWhere('is_read = false')
      .execute();

    this.sseService.sendBadgeUpdate(user.id, 0);

    return { data: { updated: true } };
  }

  async dismiss(id: string, user: User) {
    const notif = await this.notifRepo.findOne({
      where: { id, userId: user.id },
    });
    if (!notif) throw new NotFoundException('Bildiriş tapılmadı');
    await this.notifRepo.remove(notif);

    const unreadCount = await this.notifRepo.count({
      where: { userId: user.id, isRead: false },
    });
    this.sseService.sendBadgeUpdate(user.id, unreadCount);

    return { data: { id } };
  }
}
