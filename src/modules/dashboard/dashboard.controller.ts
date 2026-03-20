import { Body, Controller, Get, Put, Query, UseGuards } from '@nestjs/common';

import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { DashboardService } from './dashboard.service';
import { AuthService } from '../../auth/auth.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../shared/types/enums';
import { User } from '../../users/user.entity';

class EventsQueryDto {
  @IsOptional() @IsString() weekStart?: string;
  @IsOptional() @IsString() weekEnd?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsString() childId?: string;
}

@ApiTags('Dashboard')
@ApiBearerAuth('JWT')
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('events')
  @ApiOperation({ summary: 'Get dashboard events for the current week' })
  async getEvents(
    @Query() query: EventsQueryDto,
    @CurrentUser() user: User,
  ): Promise<unknown> {
    return this.dashboardService.getEvents(user, query);
  }
}

@ApiTags('Dashboard')
@ApiBearerAuth('JWT')
@Controller('teacher')
@UseGuards(JwtAuthGuard)
@Roles(Role.TEACHER)
export class TeacherStatsController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly authService: AuthService,
  ) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get teacher dashboard stats' })
  async getStats(@CurrentUser() user: User): Promise<unknown> {
    return this.dashboardService.getTeacherStats(user);
  }

  @Get('material-tree')
  @ApiOperation({
    summary: 'Get materials as a module/lesson tree for homework picker',
  })
  async getMaterialTree(@CurrentUser() user: User): Promise<unknown> {
    return this.dashboardService.getMaterialTree(user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get teacher settings' })
  async getSettings(@CurrentUser() user: User): Promise<unknown> {
    const settings = await this.authService.getSettings(user.id);
    const defaults = {
      appearance: { theme: 'system', language: 'az', compactMode: false },
      notifications: {
        examSubmitted: true,
        homeworkSubmitted: true,
        absenceAlert: true,
        lowScore: true,
        newMessage: true,
        meetingBooked: true,
      },
    };
    return { data: { ...defaults, ...(settings as object) } };
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update teacher settings' })
  async updateSettings(
    @CurrentUser() user: User,
    @Body() body: Record<string, unknown>,
  ): Promise<unknown> {
    const updated = await this.authService.updateSettings(user.id, body);
    return { data: updated };
  }
}
