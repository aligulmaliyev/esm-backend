import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Student } from './entities/student.entity';
import { StudentClassHistory } from './entities/student-class-history.entity';
import { User } from '../../users/user.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Parent } from '../parent/entities/parent.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { StudentController } from './student.controller';
import { StudentService } from './student.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Student,
      StudentClassHistory,
      User,
      ClassEntity,
      Parent,
      ExamAttempt,
      Exam,
      AttendanceRecord,
      Homework,
      HomeworkAssignment,
      HomeworkSubmission,
      SyllabusSection,
    ]),
  ],
  controllers: [StudentController],
  providers: [StudentService],
  exports: [StudentService],
})
export class StudentModule {}
