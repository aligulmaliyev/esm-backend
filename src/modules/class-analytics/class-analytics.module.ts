import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Student } from '../student/entities/student.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { ClassAnalyticsController } from './class-analytics.controller';
import { ClassAnalyticsService } from './class-analytics.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Student,
      ExamAssignment,
      ExamAttempt,
      Exam,
      AttendanceRecord,
      SyllabusSection,
    ]),
  ],
  controllers: [ClassAnalyticsController],
  providers: [ClassAnalyticsService],
  exports: [ClassAnalyticsService],
})
export class ClassAnalyticsModule {}
