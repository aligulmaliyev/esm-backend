import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { Exam } from '../exam/entities/exam.entity';
import { ExamQuestion } from '../exam/entities/exam-question.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamRetry } from '../exam/entities/exam-retry.entity';
import { Question } from '../question-bank/entities/question.entity';
import { Student } from '../student/entities/student.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { StudentExamController } from './student-exam.controller';
import { StudentStatsController } from './student-stats.controller';
import { StudentExamService } from './student-exam.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      Exam,
      ExamQuestion,
      ExamAssignment,
      ExamAttempt,
      ExamRetry,
      Question,
      Student,
      AttendanceRecord,
    ]),
  ],
  controllers: [StudentExamController, StudentStatsController],
  providers: [StudentExamService],
})
export class StudentExamModule {}
