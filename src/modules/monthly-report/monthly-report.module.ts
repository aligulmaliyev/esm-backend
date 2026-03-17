import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MonthlyReport } from './entities/monthly-report.entity';
import { Student } from '../student/entities/student.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { Parent } from '../parent/entities/parent.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { MonthlyReportController } from './monthly-report.controller';
import { MonthlyReportService } from './monthly-report.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MonthlyReport,
      Student,
      AttendanceRecord,
      ExamAttempt,
      ExamAssignment,
      Exam,
      SyllabusSection,
      Parent,
      ClassEntity,
    ]),
  ],
  controllers: [MonthlyReportController],
  providers: [MonthlyReportService],
  exports: [MonthlyReportService],
})
export class MonthlyReportModule {}
