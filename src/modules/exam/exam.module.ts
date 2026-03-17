import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Exam } from './entities/exam.entity';
import { ExamQuestion } from './entities/exam-question.entity';
import { ExamAssignment } from './entities/exam-assignment.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { ExamRetry } from './entities/exam-retry.entity';
import { Question } from '../question-bank/entities/question.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Student } from '../student/entities/student.entity';
import { ExamController } from './exam.controller';
import { ExamService } from './exam.service';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Exam,
      ExamQuestion,
      ExamAssignment,
      ExamAttempt,
      ExamRetry,
      Question,
      ClassEntity,
      Student,
    ]),
    NotificationModule,
  ],
  controllers: [ExamController],
  providers: [ExamService],
  exports: [ExamService],
})
export class ExamModule {}
