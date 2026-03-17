import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClassEntity } from './entities/class.entity';
import { ClassController } from './class.controller';
import { ClassService } from './class.service';
import { Student } from '../student/entities/student.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { Exam } from '../exam/entities/exam.entity';
import { User } from '../../users/user.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { TimetableEntry } from '../timetable/entities/timetable-entry.entity';
import { StudentClassHistory } from '../student/entities/student-class-history.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ClassEntity,
      Student,
      ExamAssignment,
      ExamAttempt,
      Exam,
      User,
      Homework,
      HomeworkAssignment,
      HomeworkSubmission,
      SyllabusSection,
      TimetableEntry,
      StudentClassHistory,
    ]),
  ],
  controllers: [ClassController],
  providers: [ClassService],
  exports: [ClassService],
})
export class ClassModule {}
