import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import databaseConfig from './config/database.config';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor';
import { AuthModule } from './auth/auth.module';
import { RefreshToken } from './auth/entities/refresh-token.entity';
import { User } from './users/user.entity';
import { Organization } from './organizations/organization.entity';
import { ClassEntity } from './modules/class/entities/class.entity';
import { Student } from './modules/student/entities/student.entity';
import { StudentClassHistory } from './modules/student/entities/student-class-history.entity';
import { Parent } from './modules/parent/entities/parent.entity';
import { QuestionBank } from './modules/question-bank/entities/question-bank.entity';
import { Question } from './modules/question-bank/entities/question.entity';
import { Exam } from './modules/exam/entities/exam.entity';
import { ExamQuestion } from './modules/exam/entities/exam-question.entity';
import { ExamAssignment } from './modules/exam/entities/exam-assignment.entity';
import { ExamAttempt } from './modules/exam/entities/exam-attempt.entity';
import { ExamRetry } from './modules/exam/entities/exam-retry.entity';
import { ClassModule } from './modules/class/class.module';
import { StudentModule } from './modules/student/student.module';
import { ParentModule } from './modules/parent/parent.module';
import { TeacherModule } from './modules/teacher/teacher.module';
import { QuestionBankModule } from './modules/question-bank/question-bank.module';
import { ExamModule } from './modules/exam/exam.module';
import { TimetableModule } from './modules/timetable/timetable.module';
import { TimetableEntry } from './modules/timetable/entities/timetable-entry.entity';
import { LessonCancellation } from './modules/timetable/entities/lesson-cancellation.entity';
import { LessonReschedule } from './modules/timetable/entities/lesson-reschedule.entity';
import { MakeUpOption } from './modules/timetable/entities/make-up-option.entity';
import { AttendanceRecord } from './modules/attendance/entities/attendance-record.entity';
import { SessionNote } from './modules/attendance/entities/session-note.entity';
import { SyllabusSection } from './modules/syllabus/entities/syllabus-section.entity';
import { MonthlyReport } from './modules/monthly-report/entities/monthly-report.entity';
import { GradebookConfig } from './modules/gradebook/entities/gradebook-config.entity';
import { SyllabusModule } from './modules/syllabus/syllabus.module';
import { MonthlyReportModule } from './modules/monthly-report/monthly-report.module';
import { GradebookModule } from './modules/gradebook/gradebook.module';
import { ClassAnalyticsModule } from './modules/class-analytics/class-analytics.module';
import { HomeworkModule } from './modules/homework/homework.module';
import { Homework } from './modules/homework/entities/homework.entity';
import { HomeworkAssignment } from './modules/homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from './modules/homework/entities/homework-submission.entity';
import { MaterialModule } from './modules/material/material.module';
import { Material } from './modules/material/entities/material.entity';
import { MaterialCategoryEntity } from './modules/material/entities/material-category.entity';
import { MessageModule } from './modules/message/message.module';
import { Conversation } from './modules/message/entities/conversation.entity';
import { Message } from './modules/message/entities/message.entity';
import { MeetingModule } from './modules/meeting/meeting.module';
import { MeetingSlot } from './modules/meeting/entities/meeting-slot.entity';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { PermissionModule } from './modules/permission/permission.module';
import { PermissionRequest } from './modules/permission/entities/permission-request.entity';
import { NotificationModule } from './modules/notification/notification.module';
import { Notification } from './modules/notification/entities/notification.entity';
import { StudentExamModule } from './modules/student-exam/student-exam.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditLog } from './modules/admin/entities/audit-log.entity';
import { StorageModule } from './common/services/storage.module';
import { UploadController } from './common/controllers/upload.controller';
import { SubjectModule } from './modules/subject/subject.module';
import { Subject } from './modules/subject/entities/subject.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [databaseConfig] }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        database: config.get<string>('database.name'),
        username: config.get<string>('database.user'),
        password: config.get<string>('database.pass'),
        entities: [
          User,
          Organization,
          RefreshToken,
          ClassEntity,
          Student,
          StudentClassHistory,
          Parent,
          QuestionBank,
          Question,
          Exam,
          ExamQuestion,
          ExamAssignment,
          ExamAttempt,
          ExamRetry,
          TimetableEntry,
          LessonCancellation,
          LessonReschedule,
          MakeUpOption,
          AttendanceRecord,
          SessionNote,
          SyllabusSection,
          MonthlyReport,
          GradebookConfig,
          Homework,
          HomeworkAssignment,
          HomeworkSubmission,
          Material,
          MaterialCategoryEntity,
          Conversation,
          Message,
          MeetingSlot,
          PermissionRequest,
          Notification,
          AuditLog,
          Subject,
        ],
        synchronize: true,
        logging: false,
        namingStrategy: new SnakeNamingStrategy(),
        // SSL is on unless DB_SSL=false (local PostgreSQL usually has no SSL)
        ssl:
          process.env.DB_SSL === 'false'
            ? false
            : { rejectUnauthorized: false },
      }),
    }),
    AuthModule,
    ClassModule,
    StudentModule,
    ParentModule,
    TeacherModule,
    QuestionBankModule,
    ExamModule,
    TimetableModule,
    SyllabusModule,
    MonthlyReportModule,
    GradebookModule,
    ClassAnalyticsModule,
    HomeworkModule,
    MaterialModule,
    MessageModule,
    MeetingModule,
    DashboardModule,
    PermissionModule,
    NotificationModule,
    StudentExamModule,
    AdminModule,
    StorageModule,
    SubjectModule,
  ],
  controllers: [UploadController],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseTransformInterceptor },
  ],
})
export class AppModule {}
