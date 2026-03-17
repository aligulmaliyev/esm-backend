import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GradebookConfig } from './entities/gradebook-config.entity';
import { Student } from '../student/entities/student.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { GradebookController } from './gradebook.controller';
import { GradebookService } from './gradebook.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GradebookConfig,
      Student,
      ExamAssignment,
      ExamAttempt,
      Exam,
      AttendanceRecord,
    ]),
  ],
  controllers: [GradebookController],
  providers: [GradebookService],
  exports: [GradebookService],
})
export class GradebookModule {}
