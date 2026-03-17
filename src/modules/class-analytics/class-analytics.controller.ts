import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ClassAnalyticsService } from './class-analytics.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Class Analytics')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('classes/:classId')
export class ClassAnalyticsController {
  constructor(private service: ClassAnalyticsService) {}

  @Get('analytics')
  @ApiOperation({
    summary:
      'Get full analytics for a class (scores, attendance, at-risk students)',
  })
  getAnalytics(@Param('classId') classId: string, @CurrentUser() user: User) {
    return this.service.getAnalytics(classId, user);
  }
}
