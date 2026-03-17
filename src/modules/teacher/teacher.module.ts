import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../users/user.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Student } from '../student/entities/student.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { TeacherController } from './teacher.controller';
import { TeacherService } from './teacher.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      ClassEntity,
      Student,
      ExamAttempt,
      Exam,
      ExamAssignment,
      AttendanceRecord,
      HomeworkAssignment,
      SyllabusSection,
    ]),
  ],
  controllers: [TeacherController],
  providers: [TeacherService],
})
export class TeacherModule {}
