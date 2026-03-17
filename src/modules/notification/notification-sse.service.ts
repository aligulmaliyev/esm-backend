import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Subject, Observable, filter, map } from 'rxjs';
import { MessageEvent } from '@nestjs/common';

interface SseEvent {
  userId: string;
  data: {
    type: 'notification' | 'notification_count' | 'badge_update';
    payload: unknown;
  };
}

@Injectable()
export class NotificationSseService {
  private events$ = new Subject<SseEvent>();

  constructor(private jwtService: JwtService) {}

  verifyToken(token: string): { id: string; role: string } | null {
    try {
      const payload = this.jwtService.verify<{ sub: string; role: string }>(
        token,
      );
      return { id: payload.sub, role: payload.role };
    } catch {
      return null;
    }
  }

  getStream(userId: string): Observable<MessageEvent> {
    return this.events$.pipe(
      filter((event) => event.userId === userId),
      map(
        (event) =>
          ({
            data: JSON.stringify(event.data.payload),
            type: event.data.type,
          }) as MessageEvent,
      ),
    );
  }

  emit(
    userId: string,
    type: 'notification' | 'notification_count' | 'badge_update',
    payload: unknown,
  ) {
    this.events$.next({ userId, data: { type, payload } });
  }

  sendNotification(userId: string, notification: unknown) {
    this.emit(userId, 'notification', notification);
  }

  sendBadgeUpdate(userId: string, unreadCount: number) {
    this.emit(userId, 'badge_update', { unreadCount });
  }
}
