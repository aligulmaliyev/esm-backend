import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { NotificationService } from './notification.service';
import { NotificationType } from '../../shared/types/enums';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { Student } from '../student/entities/student.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';

@Injectable()
export class NotificationSchedulerService {
  constructor(
    private notificationService: NotificationService,
    @InjectRepository(ExamAssignment)
    private assignmentRepo: Repository<ExamAssignment>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Homework) private hwRepo: Repository<Homework>,
    @InjectRepository(HomeworkAssignment)
    private hwAssignmentRepo: Repository<HomeworkAssignment>,
    @InjectRepository(HomeworkSubmission)
    private subRepo: Repository<HomeworkSubmission>,
  ) {}

  /** Daily at 09:00 — notify students whose exam deadline is tomorrow */
  @Cron('0 9 * * *')
  async checkExamDeadlines() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayStart = new Date(
      tomorrow.getFullYear(),
      tomorrow.getMonth(),
      tomorrow.getDate(),
      0,
      0,
      0,
    );
    const dayEnd = new Date(
      tomorrow.getFullYear(),
      tomorrow.getMonth(),
      tomorrow.getDate(),
      23,
      59,
      59,
    );

    const assignments = await this.assignmentRepo.find({
      where: { endDate: Between(dayStart, dayEnd) },
    });

    for (const assignment of assignments) {
      if (!assignment.classId) continue;
      const exam = await this.examRepo.findOne({
        where: { id: assignment.examId },
      });
      if (!exam) continue;

      const students = await this.studentRepo.find({
        where: { classId: assignment.classId },
      });
      for (const student of students) {
        if (student.userId) {
          void this.notificationService.create({
            userId: student.userId,
            type: NotificationType.EXAM_DEADLINE,
            title: 'İmtahan vaxtı yaxınlaşır',
            message: `"${exam.title}" üçün 24 saat qalıb`,
            metadata: { examId: exam.id, examTitle: exam.title },
            actionUrl: '/student/exams',
          });
        }
      }
    }
  }

  /** Daily at 09:00 — notify students whose homework deadline is tomorrow */
  @Cron('0 9 * * *')
  async checkHomeworkDeadlines() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayStart = new Date(
      tomorrow.getFullYear(),
      tomorrow.getMonth(),
      tomorrow.getDate(),
      0,
      0,
      0,
    );
    const dayEnd = new Date(
      tomorrow.getFullYear(),
      tomorrow.getMonth(),
      tomorrow.getDate(),
      23,
      59,
      59,
    );

    const dueAssignments = await this.hwAssignmentRepo.find({
      where: { dueDate: Between(dayStart, dayEnd) },
    });

    for (const assignment of dueAssignments) {
      const classIds = assignment.classIds ?? [];
      if (classIds.length === 0) continue;

      const hw = await this.hwRepo.findOne({ where: { id: assignment.homeworkId } });
      if (!hw) continue;

      const students = await this.studentRepo
        .createQueryBuilder('student')
        .where('student.class_id IN (:...classIds)', { classIds })
        .getMany();

      for (const student of students) {
        // Skip if already submitted
        const submitted = await this.subRepo.findOne({
          where: { homeworkId: hw.id, studentId: student.id },
        });
        if (submitted) continue;

        if (student.userId) {
          void this.notificationService.create({
            userId: student.userId,
            type: NotificationType.HOMEWORK_DEADLINE,
            title: 'Tapşırıq vaxtı yaxınlaşır',
            message: `"${hw.title}" üçün 24 saat qalıb`,
            metadata: { homeworkId: hw.id, homeworkTitle: hw.title },
            actionUrl: `/student/homework/${hw.id}`,
          });
        }
      }
    }
  }
}
