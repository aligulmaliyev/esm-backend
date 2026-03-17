import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../shared/types/enums';
import { User } from '../../users/user.entity';
import { AuthService } from '../../auth/auth.service';

@ApiTags('Parent — Settings')
@ApiBearerAuth('JWT')
@Controller('parent/settings')
@Roles(Role.PARENT)
export class ParentSettingsController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  @ApiOperation({ summary: 'Get parent settings' })
  async getSettings(@CurrentUser() user: User) {
    const settings = await this.authService.getSettings(user.id);
    const defaults = {
      appearance: { theme: 'system', language: 'az', compactMode: false },
      notifications: {
        childExamResult: true,
        lowScore: true,
        childAbsent: true,
        teacherMsg: true,
        hwStatus: false,
        meetingReminder: true,
      },
    };
    return { data: { ...defaults, ...(settings as object) } };
  }

  @Put()
  @ApiOperation({ summary: 'Update parent settings' })
  async updateSettings(
    @CurrentUser() user: User,
    @Body() body: Record<string, unknown>,
  ) {
    const updated = await this.authService.updateSettings(user.id, body);
    return { data: updated };
  }
}
