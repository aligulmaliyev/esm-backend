import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { TimetableService } from './timetable.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserResponse } from '../../shared/types/auth.types';

interface AttendanceRecordInput {
  studentId: string;
  status: string;
  note?: string;
}

interface SaveAttendanceBody {
  date: string;
  records: AttendanceRecordInput[];
}

@ApiTags('Attendance')
@ApiBearerAuth('JWT')
@Controller('classes/:classId')
export class AttendanceController {
  constructor(private readonly timetableService: TimetableService) {}

  // Static sub-routes BEFORE generic :id routes (stats before non-stats)

  @Get('attendance/stats')
  @ApiOperation({ summary: 'Get attendance statistics for a class' })
  getAttendanceStats(@Param('classId') classId: string) {
    return this.timetableService.getAttendanceStats(classId);
  }

  @Get('attendance')
  @ApiOperation({ summary: 'Get attendance records for a class' })
  @ApiQuery({ name: 'date', required: false, example: '2026-03-12' })
  @ApiQuery({ name: 'month', required: false, example: '2026-03' })
  getAttendance(
    @Param('classId') classId: string,
    @Query('date') date?: string,
    @Query('month') month?: string,
  ) {
    return this.timetableService.getClassAttendance(classId, date, month);
  }

  @Post('attendance')
  @ApiOperation({ summary: 'Save attendance records for a class' })
  saveAttendance(
    @Param('classId') classId: string,
    @Body() body: SaveAttendanceBody,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.saveAttendance(classId, body, user);
  }
}
