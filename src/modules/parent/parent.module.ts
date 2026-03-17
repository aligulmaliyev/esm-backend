import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { Parent } from './entities/parent.entity';
import { Student } from '../student/entities/student.entity';
import { User } from '../../users/user.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { Material } from '../material/entities/material.entity';
import { MonthlyReport } from '../monthly-report/entities/monthly-report.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { ParentController } from './parent.controller';
import { ParentService } from './parent.service';
import { ParentChildrenController } from './parent-children.controller';
import { ParentChildrenService } from './parent-children.service';
import { ParentSettingsController } from './parent-settings.controller';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      Parent,
      Student,
      User,
      AttendanceRecord,
      ExamAttempt,
      ExamAssignment,
      Exam,
      Homework,
      HomeworkAssignment,
      HomeworkSubmission,
      Material,
      MonthlyReport,
      SyllabusSection,
      ClassEntity,
    ]),
  ],
  controllers: [
    ParentController,
    ParentChildrenController,
    ParentSettingsController,
  ],
  providers: [ParentService, ParentChildrenService],
  exports: [ParentService],
})
export class ParentModule {}
