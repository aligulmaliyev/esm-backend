import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { TimetableService } from './timetable.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserResponse } from '../../shared/types/auth.types';

@ApiTags('Timetable')
@ApiBearerAuth('JWT')
@Controller('parent/timetable')
export class ParentTimetableController {
  constructor(private readonly timetableService: TimetableService) {}

  @Get()
  @ApiOperation({ summary: "Get parent's children timetable" })
  @ApiQuery({ name: 'childId', required: false })
  getParentTimetable(
    @CurrentUser() user: UserResponse,
    @Query('childId') childId?: string,
  ) {
    return this.timetableService.getParentTimetable(user, childId);
  }
}
