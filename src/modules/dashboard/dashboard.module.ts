import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { TimetableEntry } from '../timetable/entities/timetable-entry.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { MeetingSlot } from '../meeting/entities/meeting-slot.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { Student } from '../student/entities/student.entity';
import { Material } from '../material/entities/material.entity';
import { QuestionBank } from '../question-bank/entities/question-bank.entity';
import { Question } from '../question-bank/entities/question.entity';
import { Message } from '../message/entities/message.entity';
import { Conversation } from '../message/entities/conversation.entity';
import {
  DashboardController,
  TeacherStatsController,
} from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      TimetableEntry,
      ExamAssignment,
      Exam,
      Homework,
      HomeworkAssignment,
      HomeworkSubmission,
      MeetingSlot,
      ExamAttempt,
      AttendanceRecord,
      Student,
      Material,
      QuestionBank,
      Question,
      Message,
      Conversation,
    ]),
  ],
  controllers: [DashboardController, TeacherStatsController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
