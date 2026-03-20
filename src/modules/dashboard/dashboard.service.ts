import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { TimetableEntry } from '../timetable/entities/timetable-entry.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { MeetingSlot } from '../meeting/entities/meeting-slot.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { Student } from '../student/entities/student.entity';
import { Material } from '../material/entities/material.entity';
import { QuestionBank } from '../question-bank/entities/question-bank.entity';
import { Question } from '../question-bank/entities/question.entity';
import { Message } from '../message/entities/message.entity';
import { Conversation } from '../message/entities/conversation.entity';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

interface DashboardEvent {
  id: string;
  type: string;
  color: string;
  title: string;
  timeLabel: string;
  detail?: string;
  count?: number;
  status?: string;
  navigateTo?: string;
  actionLabel?: string;
}

const DAY_NAMES = ['B.', 'B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.'];

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(TimetableEntry)
    private entryRepo: Repository<TimetableEntry>,
    @InjectRepository(ExamAssignment)
    private examAssignmentRepo: Repository<ExamAssignment>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(Homework) private hwRepo: Repository<Homework>,
    @InjectRepository(HomeworkAssignment)
    private hwAssignmentRepo: Repository<HomeworkAssignment>,
    @InjectRepository(HomeworkSubmission)
    private hwSubRepo: Repository<HomeworkSubmission>,
    @InjectRepository(MeetingSlot) private slotRepo: Repository<MeetingSlot>,
    @InjectRepository(ExamAttempt) private attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Material) private materialRepo: Repository<Material>,
    @InjectRepository(QuestionBank) private bankRepo: Repository<QuestionBank>,
    @InjectRepository(Question) private questionRepo: Repository<Question>,
    @InjectRepository(Message) private messageRepo: Repository<Message>,
    @InjectRepository(Conversation) private conversationRepo: Repository<Conversation>,
  ) {}

  async getEvents(
    user: User,
    query: { weekStart?: string; weekEnd?: string },
  ): Promise<{ data: DashboardEvent[] }> {
    const weekStart = query.weekStart ?? new Date().toISOString().slice(0, 10);
    const weekEnd =
      query.weekEnd ??
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const events: DashboardEvent[] = [];

    if (user.role === Role.TEACHER) {
      // 1. Timetable entries this week (as "class" events)
      const entries = await this.entryRepo.find({
        where: { teacherId: user.id, isActive: true },
      });
      for (const e of entries.slice(0, 10)) {
        events.push({
          id: `class-${e.id}`,
          type: 'class',
          color: 'blue',
          title: e.className,
          timeLabel: `${DAY_NAMES[e.dayOfWeek] ?? '?'} ${e.startTime}`,
          detail: e.room ?? e.subject,
        });
      }

      // 2. Exams active (published)
      const exams = await this.examRepo
        .createQueryBuilder('exam')
        .where('exam.teacher_id = :tid', { tid: user.id })
        .andWhere('exam.status = :status', { status: 'PUBLISHED' })
        .getMany();
      for (const exam of exams.slice(0, 5)) {
        events.push({
          id: `exam-${exam.id}`,
          type: 'exam',
          color: 'purple',
          title: exam.title,
          timeLabel: 'Aktiv',
          status: 'active',
        });
      }

      // 3. Homework deadlines this week
      const hwAssignmentsThisWeek = await this.hwAssignmentRepo
        .createQueryBuilder('a')
        .where('a.due_date BETWEEN :start AND :end', {
          start: weekStart,
          end: weekEnd,
        })
        .getMany();
      if (hwAssignmentsThisWeek.length > 0) {
        const hwIds = [...new Set(hwAssignmentsThisWeek.map((a) => a.homeworkId))];
        const teacherHw = await this.hwRepo.find({
          where: { id: In(hwIds), teacherId: user.id, status: 'ACTIVE' },
        });
        for (const hw of teacherHw) {
          const assignment = hwAssignmentsThisWeek.find(
            (a) => a.homeworkId === hw.id,
          );
          const notSubmitted =
            (assignment?.totalCount ?? 0) - (assignment?.submittedCount ?? 0);
          events.push({
            id: `hw-${hw.id}`,
            type: 'homework_deadline',
            color: 'red',
            title: hw.title,
            timeLabel: assignment?.dueDate
              ? new Date(assignment.dueDate).toLocaleDateString('az-AZ', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })
              : '',
            detail:
              notSubmitted > 0
                ? `${notSubmitted} nəfər göndərməyib`
                : 'Hamı göndərib',
          });
        }
      }

      // 4. Booked meetings this week
      const slots = await this.slotRepo
        .createQueryBuilder('slot')
        .where('slot.teacher_id = :tid', { tid: user.id })
        .andWhere('slot.status = :status', { status: 'BOOKED' })
        .andWhere('slot.date BETWEEN :start AND :end', {
          start: weekStart,
          end: weekEnd,
        })
        .getMany();
      for (const slot of slots) {
        const booking = slot.booking;
        events.push({
          id: `meeting-${slot.id}`,
          type: 'meeting',
          color: 'green',
          title: booking ? `${booking.parentName} ilə görüş` : 'Görüş',
          timeLabel: `${slot.date.slice(8, 10)}.${slot.date.slice(5, 7)} ${slot.startTime}`,
        });
      }

      // 5. Grading pending (ungraded submitted attempts)
      const pendingGrading = await this.attemptRepo
        .createQueryBuilder('attempt')
        .where('attempt.status = :status', { status: 'SUBMITTED' })
        .getCount();
      if (pendingGrading > 0) {
        events.push({
          id: 'grading-pending',
          type: 'grading',
          color: 'orange',
          title: `${pendingGrading} qiymətləndirmə gözləyir`,
          timeLabel: 'Gözləyir',
          count: pendingGrading,
          actionLabel: 'Qiymətləndir',
        });
      }

      // 6. Attendance alerts (students with 3+ absences this month)
      const currentMonth = new Date().toISOString().slice(0, 7);
      const absentees = await this.attendanceRepo
        .createQueryBuilder('ar')
        .select('ar.student_id', 'studentId')
        .addSelect('ar.student_name', 'studentName')
        .addSelect('COUNT(*)', 'count')
        .where('ar.teacher_id = :tid', { tid: user.id })
        .andWhere('ar.status = :status', { status: 'ABSENT' })
        .andWhere('ar.date LIKE :month', { month: `${currentMonth}%` })
        .groupBy('ar.student_id, ar.student_name')
        .having('COUNT(*) >= 3')
        .getRawMany<{
          studentId: string;
          studentName: string;
          count: string;
        }>();

      for (const absentee of absentees.slice(0, 3)) {
        events.push({
          id: `alert-${absentee.studentId}`,
          type: 'attendance_alert',
          color: 'amber',
          title: `${absentee.studentName} ${absentee.count} dərsdə olmayıb`,
          timeLabel: 'Bu ay',
          navigateTo: `/teacher/students/${absentee.studentId}`,
        });
      }
    } else if (user.role === Role.STUDENT) {
      const student = await this.studentRepo.findOne({
        where: { userId: user.id },
      });
      if (student?.classId) {
        const entries = await this.entryRepo.find({
          where: { classId: student.classId, isActive: true },
        });
        for (const e of entries.slice(0, 8)) {
          events.push({
            id: `class-${e.id}`,
            type: 'class',
            color: 'blue',
            title: e.className,
            timeLabel: `${DAY_NAMES[e.dayOfWeek] ?? '?'} ${e.startTime}`,
          });
        }

        const studentAssignments = await this.hwAssignmentRepo
          .createQueryBuilder('a')
          .where(':classId = ANY(a.class_ids)', { classId: student.classId })
          .andWhere('a.due_date >= :today', { today: weekStart })
          .andWhere('a.status = :status', { status: 'ACTIVE' })
          .getMany();
        if (studentAssignments.length > 0) {
          const hwIdsForStudent = [
            ...new Set(studentAssignments.map((a) => a.homeworkId)),
          ];
          const studentHw = await this.hwRepo.find({
            where: { id: In(hwIdsForStudent), status: 'ACTIVE' },
          });
          for (const hw of studentHw.slice(0, 5)) {
            const assignment = studentAssignments.find(
              (a) => a.homeworkId === hw.id,
            );
            events.push({
              id: `hw-${hw.id}`,
              type: 'homework_deadline',
              color: 'red',
              title: hw.title,
              timeLabel: assignment?.dueDate
                ? new Date(assignment.dueDate).toLocaleDateString('az-AZ')
                : '',
            });
          }
        }
      }
    }

    return { data: events };
  }

  async getTeacherStats(user: User): Promise<{ data: Record<string, unknown> }> {
    const [
      studentCount,
      classCountRaw,
      publishedExamCount,
      draftExamCount,
      bankCount,
      questionCount,
    ] = await Promise.all([
      this.studentRepo.count({ where: { teacherId: user.id } }),
      this.studentRepo
        .createQueryBuilder('student')
        .select('COUNT(DISTINCT student.class_id)', 'count')
        .where('student.teacher_id = :tid', { tid: user.id })
        .getRawOne<{ count: string }>(),
      this.examRepo.count({
        where: { teacherId: user.id, status: 'PUBLISHED' as never },
      }),
      this.examRepo.count({
        where: { teacherId: user.id, status: 'DRAFT' as never },
      }),
      this.bankRepo.count({ where: { teacherId: user.id } }),
      this.questionRepo.count({ where: { teacherId: user.id } }),
    ]);

    const classCount = parseInt(classCountRaw?.count ?? '0', 10);

    // Avg score from submitted/graded attempts
    const attemptsAvg = await this.attemptRepo
      .createQueryBuilder('attempt')
      .select('AVG(attempt.percentage)', 'avg')
      .where('attempt.status IN (:...statuses)', {
        statuses: ['SUBMITTED', 'GRADED'],
      })
      .getRawOne<{ avg: string | null }>();
    const avgPassRate = Math.round(parseFloat(attemptsAvg?.avg ?? '0'));

    // Submissions this month
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const submittedThisMonth = await this.hwSubRepo
      .createQueryBuilder('submission')
      .where(
        'submission.submitted_at >= :monthStart AND submission.submitted_at < :monthEnd',
        {
          monthStart: monthStart.toISOString(),
          monthEnd: monthEnd.toISOString(),
        },
      )
      .getCount();

    // Recent exam avg scores (last 5 exams with attempt avg)
    const recentExamRows = await this.examRepo
      .createQueryBuilder('exam')
      .leftJoin(
        ExamAttempt,
        'attempt',
        'attempt.exam_id = exam.id::text AND attempt.percentage IS NOT NULL',
      )
      .select('exam.id', 'id')
      .addSelect('exam.title', 'name')
      .addSelect('COALESCE(AVG(attempt.percentage), 0)', 'avg')
      .where('exam.teacher_id = :tid', { tid: user.id })
      .groupBy('exam.id, exam.title, exam.created_at')
      .orderBy('exam.created_at', 'DESC')
      .limit(5)
      .getRawMany<{ id: string; name: string; avg: string }>();
    const recentExamScores = recentExamRows
      .map((e) => ({
        id: e.id,
        name: e.name.length > 12 ? e.name.slice(0, 12) + '…' : e.name,
        avg: Math.round(parseFloat(e.avg) || 0),
      }))
      .reverse();

    // Unread message count
    const conversations = await this.conversationRepo
      .createQueryBuilder('conv')
      .select('conv.id')
      .where(`conv.participants @> :p::jsonb`, {
        p: JSON.stringify([{ userId: user.id }]),
      })
      .getMany();
    const convIds = conversations.map((c) => c.id);
    let unreadMessageCount = 0;
    if (convIds.length > 0) {
      unreadMessageCount = await this.messageRepo
        .createQueryBuilder('msg')
        .where('msg.conversation_id = ANY(:convIds)', { convIds })
        .andWhere('msg.sender_id != :uid', { uid: user.id })
        .andWhere(`NOT (msg.read_by @> :rb::jsonb)`, {
          rb: JSON.stringify([{ userId: user.id }]),
        })
        .getCount();
    }

    return {
      data: {
        studentCount,
        classCount,
        publishedExamCount,
        draftExamCount,
        bankCount,
        questionCount,
        avgPassRate,
        submittedThisMonth,
        recentExamScores,
        unreadMessageCount,
      },
    };
  }

  // GET /teacher/material-tree — flat list of materials grouped as modules for homework picker
  async getMaterialTree(user: User): Promise<{ data: unknown[] }> {
    const qb = this.materialRepo
      .createQueryBuilder('material')
      .leftJoinAndSelect('material.categoryEntity', 'category')
      .where('material.is_published = true');

    if (user.role === Role.TEACHER) {
      qb.andWhere('material.teacher_id = :tid', { tid: user.id });
    } else if (user.role === Role.COURSE) {
      qb.andWhere('material.organization_id = :orgId', {
        orgId: user.organizationId,
      });
    }

    qb.orderBy('material.created_at', 'ASC');
    const materials = await qb.getMany();

    // Group by categoryId as a simple "module" structure
    const grouped: Record<
      string,
      {
        id: string;
        title: string;
        description: string;
        order: number;
        lessons: unknown[];
      }
    > = {};

    // Fallback labels for legacy slug-based categoryIds
    const legacyLabels: Record<string, string> = {
      LECTURE_SLIDES: 'Mühazirə Slaydları',
      READING: 'Oxu Materialları',
      VIDEO: 'Video',
      CODE_EXAMPLE: 'Kod Nümunəsi',
      EXTERNAL_RESOURCE: 'Xarici Resurslar',
      TEMPLATE: 'Şablonlar',
      EXAM_PREP: 'İmtahan Hazırlığı',
      OTHER: 'Digər',
    };

    // Map backend fileType (PDF, DOCX, LINK, etc.) to frontend MaterialType enum
    const toFrontendType = (fileType: string | null): string => {
      if (!fileType) return 'FILE';
      if (fileType === 'LINK') return 'LINK';
      return 'FILE';
    };

    materials.forEach((mat, idx) => {
      const cat = mat.categoryId ?? 'OTHER';
      // Prefer the joined category name, fall back to legacy slug map, then the raw id
      const catTitle =
        mat.categoryEntity?.name ?? legacyLabels[cat] ?? 'Digər';
      if (!grouped[cat]) {
        grouped[cat] = {
          id: cat,
          title: catTitle,
          description: '',
          order: idx,
          lessons: [],
        };
      }
      grouped[cat].lessons.push({
        id: mat.id,
        moduleId: cat,
        title: mat.title,
        order: idx,
        materials: [
          {
            id: mat.id,
            title: mat.title,
            type: toFrontendType(mat.fileType),
            lessonId: mat.id,
          },
        ],
      });
    });

    return { data: Object.values(grouped) };
  }
}
