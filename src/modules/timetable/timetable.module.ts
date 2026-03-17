import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TimetableEntry } from './entities/timetable-entry.entity';
import { LessonCancellation } from './entities/lesson-cancellation.entity';
import { LessonReschedule } from './entities/lesson-reschedule.entity';
import { MakeUpOption } from './entities/make-up-option.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { SessionNote } from '../attendance/entities/session-note.entity';
import { Student } from '../student/entities/student.entity';
import { PermissionRequest } from '../permission/entities/permission-request.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { TimetableController } from './timetable.controller';
import { StudentTimetableController } from './student-timetable.controller';
import { ParentTimetableController } from './parent-timetable.controller';
import { CourseTimetableController } from './course-timetable.controller';
import { AttendanceController } from './attendance.controller';
import { SessionNoteController } from './session-note.controller';
import { StandaloneAttendanceController } from './standalone-attendance.controller';
import { TimetableService } from './timetable.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TimetableEntry,
      LessonCancellation,
      LessonReschedule,
      MakeUpOption,
      AttendanceRecord,
      SessionNote,
      Student,
      PermissionRequest,
      ClassEntity,
    ]),
  ],
  controllers: [
    TimetableController,
    StudentTimetableController,
    ParentTimetableController,
    CourseTimetableController,
    AttendanceController,
    SessionNoteController,
    StandaloneAttendanceController,
  ],
  providers: [TimetableService],
  exports: [TimetableService],
})
export class TimetableModule {}
