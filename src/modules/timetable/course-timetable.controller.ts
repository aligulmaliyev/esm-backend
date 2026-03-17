import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { TimetableService } from './timetable.service';
import { TimetableFilterDto } from './dto/timetable.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserResponse } from '../../shared/types/auth.types';

@ApiTags('Timetable')
@ApiBearerAuth('JWT')
@Controller('course/timetable')
export class CourseTimetableController {
  constructor(private readonly timetableService: TimetableService) {}

  // Static routes BEFORE any :id routes

  @Get('stats')
  @ApiOperation({ summary: 'Get course timetable statistics' })
  getCourseStats(@CurrentUser() user: UserResponse) {
    return this.timetableService.getCourseStats(user);
  }

  @Get('conflicts')
  @ApiOperation({ summary: 'Get course-level timetable conflicts' })
  getCourseConflicts(@CurrentUser() user: UserResponse) {
    return this.timetableService.getCourseConflicts(user);
  }

  @Get()
  @ApiOperation({ summary: 'Get all timetable entries for organization' })
  @ApiQuery({ name: 'teacherId', required: false })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'room', required: false })
  getCourseTimetable(
    @CurrentUser() user: UserResponse,
    @Query() filter: TimetableFilterDto,
  ) {
    return this.timetableService.getCourseTimetable(user, filter);
  }
}
