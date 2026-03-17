import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { TimetableService } from './timetable.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserResponse } from '../../shared/types/auth.types';

@ApiTags('Timetable')
@ApiBearerAuth('JWT')
@Controller('student/timetable')
export class StudentTimetableController {
  constructor(private readonly timetableService: TimetableService) {}

  @Get()
  @ApiOperation({ summary: "Get student's timetable entries" })
  getStudentTimetable(@CurrentUser() user: UserResponse) {
    return this.timetableService.getStudentTimetable(user);
  }
}
