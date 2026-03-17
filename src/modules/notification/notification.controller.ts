import {
  Controller,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { MessageEvent } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { NotificationService } from './notification.service';
import { NotificationSseService } from './notification-sse.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../users/user.entity';

@ApiTags('Notifications')
@ApiBearerAuth('JWT')
@Controller('notifications')
export class NotificationController {
  constructor(
    private notificationService: NotificationService,
    private sseService: NotificationSseService,
  ) {}

  /** SSE stream — JWT passed as ?token= query param (EventSource can't set headers) */
  @Public()
  @Sse('stream')
  @ApiOperation({ summary: 'SSE stream for real-time notifications' })
  stream(@Query('token') token: string): Observable<MessageEvent> {
    const user = this.sseService.verifyToken(token);
    if (!user) throw new UnauthorizedException('Keçərsiz token');
    return this.sseService.getStream(user.id);
  }

  @Patch('read-all')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllRead(@CurrentUser() user: User) {
    return this.notificationService.markAllRead(user);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get paginated notifications for current user' })
  findAll(
    @CurrentUser() user: User,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('filter') filter?: string,
    @Query('childId') _childId?: string,
  ) {
    return this.notificationService.findAll(
      user,
      Number(page) || 1,
      Number(limit) || 20,
      filter,
    );
  }

  @Patch(':id/read')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Mark a single notification as read' })
  markRead(@Param('id') id: string, @CurrentUser() user: User) {
    return this.notificationService.markRead(id, user);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Dismiss/delete a notification' })
  dismiss(@Param('id') id: string, @CurrentUser() user: User) {
    return this.notificationService.dismiss(id, user);
  }
}
