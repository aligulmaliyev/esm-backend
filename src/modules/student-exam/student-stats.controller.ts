import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../shared/types/enums';
import { User } from '../../users/user.entity';
import { AuthService } from '../../auth/auth.service';
import { StudentExamService } from './student-exam.service';

@ApiTags('Student — Stats')
@ApiBearerAuth('JWT')
@Controller('student')
@Roles(Role.STUDENT)
export class StudentStatsController {
  constructor(
    private readonly service: StudentExamService,
    private readonly authService: AuthService,
  ) {}

  @Get('stats')
  @ApiOperation({
    summary:
      'Student dashboard stats (exam counts, avg score, attendance, recent results)',
  })
  @ApiResponse({ status: 200, description: 'Aggregated student statistics' })
  getStats(@CurrentUser() user: User) {
    return this.service.getStats(user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get student settings' })
  async getSettings(@CurrentUser() user: User) {
    const settings = await this.authService.getSettings(user.id);
    const defaults = {
      appearance: { theme: 'system', language: 'az', compactMode: false },
      notifications: {
        examAssigned: true,
        examDeadline: true,
        examResult: true,
        newMaterial: false,
        newHw: true,
        hwGraded: false,
        timetableChange: false,
      },
    };
    return { data: { ...defaults, ...(settings as object) } };
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update student settings' })
  async updateSettings(
    @CurrentUser() user: User,
    @Body() body: Record<string, unknown>,
  ) {
    const updated = await this.authService.updateSettings(user.id, body);
    return { data: updated };
  }
}
