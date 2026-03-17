import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionRequest } from './entities/permission-request.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { TimetableEntry } from '../timetable/entities/timetable-entry.entity';
import {
  PermissionController,
  ParentPermissionController,
} from './permission.controller';
import { PermissionService } from './permission.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PermissionRequest,
      Student,
      Parent,
      AttendanceRecord,
      TimetableEntry,
    ]),
  ],
  controllers: [PermissionController, ParentPermissionController],
  providers: [PermissionService],
  exports: [PermissionService],
})
export class PermissionModule {}
