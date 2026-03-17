import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Homework } from './entities/homework.entity';
import { HomeworkAssignment } from './entities/homework-assignment.entity';
import { HomeworkSubmission } from './entities/homework-submission.entity';
import { Student } from '../student/entities/student.entity';
import { Material } from '../material/entities/material.entity';
import { HomeworkController } from './homework.controller';
import { StudentHomeworkController } from './student-homework.controller';
import { HomeworkService } from './homework.service';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Homework,
      HomeworkAssignment,
      HomeworkSubmission,
      Student,
      Material,
    ]),
    NotificationModule,
  ],
  controllers: [HomeworkController, StudentHomeworkController],
  providers: [HomeworkService],
  exports: [HomeworkService],
})
export class HomeworkModule {}
