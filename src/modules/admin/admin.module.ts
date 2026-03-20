import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../users/user.entity';
import { Organization } from '../../organizations/organization.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { Exam } from '../exam/entities/exam.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { AuditLog } from './entities/audit-log.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { CourseStatsController } from './course-stats.controller';
import { CourseStatsService } from './course-stats.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      User,
      Organization,
      Student,
      Parent,
      ClassEntity,
      Exam,
      ExamAttempt,
      AttendanceRecord,
      AuditLog,
    ]),
  ],
  controllers: [AdminController, CourseStatsController],
  providers: [AdminService, CourseStatsService],
})
export class AdminModule {}
