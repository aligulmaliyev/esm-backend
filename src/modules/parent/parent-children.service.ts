import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Parent } from './entities/parent.entity';
import { Student } from '../student/entities/student.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { Exam } from '../exam/entities/exam.entity';
import { Homework } from '../homework/entities/homework.entity';
import { HomeworkAssignment } from '../homework/entities/homework-assignment.entity';
import { HomeworkSubmission } from '../homework/entities/homework-submission.entity';
import { Material } from '../material/entities/material.entity';
import { MonthlyReport } from '../monthly-report/entities/monthly-report.entity';
import { SyllabusSection } from '../syllabus/entities/syllabus-section.entity';
import { ClassEntity } from '../class/entities/class.entity';
import { User } from '../../users/user.entity';
import { ExamAttemptStatus } from '../../shared/types/enums';

@Injectable()
export class ParentChildrenService {
  constructor(
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(ExamAttempt) private attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(ExamAssignment)
    private assignmentRepo: Repository<ExamAssignment>,
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(Homework) private homeworkRepo: Repository<Homework>,
    @InjectRepository(HomeworkAssignment)
    private hwAssignmentRepo: Repository<HomeworkAssignment>,
    @InjectRepository(HomeworkSubmission)
    private submissionRepo: Repository<HomeworkSubmission>,
    @InjectRepository(Material) private materialRepo: Repository<Material>,
    @InjectRepository(MonthlyReport)
    private reportRepo: Repository<MonthlyReport>,
    @InjectRepository(SyllabusSection)
    private syllabusRepo: Repository<SyllabusSection>,
    @InjectRepository(ClassEntity) private classRepo: Repository<ClassEntity>,
    @InjectRepository(User) private userRepo: Repository<User>,
  ) {}

  private async getParentOrThrow(user: User): Promise<Parent> {
    const parent = await this.parentRepo.findOne({
      where: { userId: user.id },
    });
    if (!parent) throw new NotFoundException('Valideyn tapılmadı');
    return parent;
  }

  private async getChildOrThrow(
    childId: string,
    parent: Parent,
  ): Promise<Student> {
    if (!parent.childrenIds.includes(childId)) {
      throw new ForbiddenException('Bu tələbəyə giriş icazəniz yoxdur');
    }
    const student = await this.studentRepo.findOne({ where: { id: childId } });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');
    return student;
  }

  /**
   * Build a rich ChildSummary object.
   * When full=false, skip heavy arrays (examResults, homeworkList, attendanceDays, moduleProgress).
   */
  private async buildChildSummary(student: Student, full: boolean) {
    const studentId = student.id;
    const now = new Date();

    // ── Teacher info ─────────────────────────────────────────────────
    let teacherName = student.className ? '' : '';
    let teacherPhone: string | undefined;
    let teacherEmail: string | undefined;

    if (student.classId) {
      const cls = await this.classRepo.findOne({
        where: { id: student.classId },
      });
      if (cls) {
        teacherName = cls.teacherName;
        // Fetch teacher User record for phone/email
        const teacherUser = await this.userRepo.findOne({
          where: { id: cls.teacherId },
        });
        if (teacherUser) {
          teacherPhone = teacherUser.phone ?? undefined;
          teacherEmail = teacherUser.email;
        }
      }
    }

    // ── Attendance ────────────────────────────────────────────────────
    const allAttendance = await this.attendanceRepo.find({
      where: { studentId },
      order: { date: 'DESC' },
    });

    // Current month summary
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const monthAttendance = allAttendance.filter(
      (record) => record.date >= monthStart,
    );

    const attendanceSummary = {
      present: monthAttendance.filter((record) => record.status === 'PRESENT')
        .length,
      absent: monthAttendance.filter((record) => record.status === 'ABSENT')
        .length,
      late: monthAttendance.filter((record) => record.status === 'LATE').length,
      excused: monthAttendance.filter((record) => record.status === 'EXCUSED')
        .length,
      total: monthAttendance.length,
    };

    const attendanceRate =
      monthAttendance.length > 0
        ? Math.round(
            ((attendanceSummary.present +
              attendanceSummary.late +
              attendanceSummary.excused) /
              monthAttendance.length) *
              100,
          )
        : 0;

    // attendanceDays for heatmap (last 30 records, lowercase status for frontend)
    const attendanceDays = full
      ? allAttendance.slice(0, 30).map((record) => ({
          date: record.date,
          status: record.status.toLowerCase() as
            | 'present'
            | 'absent'
            | 'late'
            | 'excused',
        }))
      : undefined;

    // ── Exam attempts ────────────────────────────────────────────────
    const allAttempts = await this.attemptRepo.find({
      where: { studentId },
      order: { submittedAt: 'DESC' },
    });

    // Include both GRADED (manually reviewed) and SUBMITTED (auto-graded) attempts that have a score
    const gradedAttempts = allAttempts.filter(
      (attempt) =>
        (attempt.status === ExamAttemptStatus.GRADED ||
          attempt.status === ExamAttemptStatus.SUBMITTED) &&
        attempt.percentage != null,
    );
    const completedExamCount = allAttempts.filter(
      (attempt) => attempt.status !== ExamAttemptStatus.IN_PROGRESS,
    ).length;

    const avgScore =
      gradedAttempts.length > 0
        ? Math.round(
            gradedAttempts.reduce(
              (sum, attempt) => sum + (attempt.percentage ?? 0),
              0,
            ) / gradedAttempts.length,
          )
        : 0;

    const passingScore = 50; // default passing threshold (percentage)
    const passRate =
      gradedAttempts.length > 0
        ? Math.round(
            (gradedAttempts.filter(
              (attempt) => (attempt.percentage ?? 0) >= passingScore,
            ).length /
              gradedAttempts.length) *
              100,
          )
        : 0;

    // Fetch exam entities for title/totalPoints
    const attemptExamIds = [
      ...new Set(allAttempts.map((attempt) => attempt.examId)),
    ];
    const examEntities =
      attemptExamIds.length > 0
        ? await this.examRepo.find({ where: { id: In(attemptExamIds) } })
        : [];
    const examMap = new Map(examEntities.map((exam) => [exam.id, exam]));

    // recentExams — last 5 non-in-progress
    const recentExams = allAttempts
      .filter((attempt) => attempt.status !== ExamAttemptStatus.IN_PROGRESS)
      .slice(0, 5)
      .map((attempt) => {
        const exam = examMap.get(attempt.examId);
        return {
          id: attempt.id,
          title: exam?.title ?? 'İmtahan',
          score: attempt.score ?? 0,
          totalPoints: exam?.totalPoints ?? 100,
          passed: (attempt.percentage ?? 0) >= passingScore,
          submittedAt: attempt.submittedAt?.toISOString() ?? now.toISOString(),
          subject: exam ? exam.title : '',
        };
      });

    // examResults — full list for children-page tab (same shape as recentExams but all)
    const examResults = full
      ? allAttempts
          .filter((attempt) => attempt.status !== ExamAttemptStatus.IN_PROGRESS)
          .map((attempt) => {
            const exam = examMap.get(attempt.examId);
            return {
              id: attempt.id,
              title: exam?.title ?? 'İmtahan',
              score: attempt.score ?? 0,
              totalPoints: exam?.totalPoints ?? 100,
              passed: (attempt.percentage ?? 0) >= passingScore,
              submittedAt:
                attempt.submittedAt?.toISOString() ?? now.toISOString(),
              subject: exam ? exam.title : '',
            };
          })
      : undefined;

    // Last exam info
    const lastAttempt = allAttempts.find(
      (attempt) => attempt.status !== ExamAttemptStatus.IN_PROGRESS,
    );
    const lastExam = lastAttempt ? examMap.get(lastAttempt.examId) : undefined;

    // examTrend — monthly avg scores for last 6 months
    const examTrend = this.buildExamTrend(gradedAttempts);

    // ── Upcoming exams ───────────────────────────────────────────────
    let upcomingExamCount = 0;
    if (student.classId) {
      const assignments = await this.assignmentRepo.find({
        where: { classId: student.classId },
      });
      const futureAssignments = assignments.filter(
        (assignment) => assignment.endDate > now,
      );
      const attemptedExamIds = new Set(
        allAttempts.map((attempt) => attempt.examId),
      );
      upcomingExamCount = futureAssignments.filter(
        (assignment) => !attemptedExamIds.has(assignment.examId),
      ).length;
    }

    // ── Homework ─────────────────────────────────────────────────────
    let homeworkList: Array<{
      id: string;
      title: string;
      dueDate: string;
      status: 'pending' | 'submitted' | 'graded' | 'late';
      score?: number;
      maxScore: number;
      feedback?: string;
      submittedAt?: string;
    }> = [];

    let homeworkSubmittedCount = 0;
    let homeworkTotalCount = 0;
    let avgHomeworkScore = 0;

    if (student.classId) {
      // Get all homework assignments for this class
      const classAssignments = await this.hwAssignmentRepo
        .createQueryBuilder('a')
        .where(':classId = ANY(a.class_ids)', { classId: student.classId })
        .getMany();

      const classHwIds = [
        ...new Set(classAssignments.map((a) => a.homeworkId)),
      ];
      const classHomeworkRaw =
        classHwIds.length > 0
          ? await this.homeworkRepo.find({ where: { id: In(classHwIds) } })
          : [];
      const classHomework = classHomeworkRaw.map((hw) => ({
        ...hw,
        dueDate:
          classAssignments.find((a) => a.homeworkId === hw.id)?.dueDate ?? null,
      }));

      homeworkTotalCount = classHomework.length;

      // Get student's submissions
      const hwIds = classHomework.map((homework) => homework.id);
      const submissions =
        hwIds.length > 0
          ? await this.submissionRepo.find({
              where: { studentId, homeworkId: In(hwIds) },
            })
          : [];

      const submissionMap = new Map(
        submissions.map((submission) => [submission.homeworkId, submission]),
      );
      homeworkSubmittedCount = submissions.length;

      const gradedSubmissions = submissions.filter(
        (submission) =>
          (submission.status === 'CHECKED' ||
            submission.status === 'COMPLETED') &&
          submission.score != null,
      );
      avgHomeworkScore =
        gradedSubmissions.length > 0
          ? Math.round(
              gradedSubmissions.reduce(
                (sum, submission) =>
                  sum + ((submission.score ?? 0) / submission.maxScore) * 100,
                0,
              ) / gradedSubmissions.length,
            )
          : 0;

      if (full) {
        homeworkList = classHomework.map((hw) => {
          const sub = submissionMap.get(hw.id);
          let status: 'pending' | 'submitted' | 'graded' | 'late' = 'pending';
          if (sub) {
            if (sub.status === 'CHECKED' || sub.status === 'COMPLETED') status = 'graded';
            else if (sub.isLate || sub.status === 'LATE') status = 'late';
            else status = 'submitted';
          } else if (hw.dueDate && hw.dueDate < now) {
            status = 'late';
          }
          return {
            id: sub?.id ?? hw.id,
            title: hw.title,
            dueDate: hw.dueDate ? hw.dueDate.toISOString() : '',
            status,
            score: sub?.score ?? undefined,
            maxScore: hw.maxScore,
            feedback: sub?.feedback ?? undefined,
            submittedAt: sub?.submittedAt?.toISOString() ?? undefined,
          };
        });
      }
    }

    // ── Program progress ─────────────────────────────────────────────
    let programProgress = 0;
    let moduleProgress: Array<{
      moduleId: string;
      moduleName: string;
      progress: number;
      completedLessons: number;
      totalLessons: number;
    }> = [];

    if (student.classId) {
      const sections = await this.syllabusRepo.find({
        where: { classId: student.classId },
        order: { order: 'ASC' },
      });

      if (sections.length > 0) {
        const completedCount = sections.filter(
          (s) => s.status === 'completed',
        ).length;
        programProgress = Math.round((completedCount / sections.length) * 100);

        if (full) {
          moduleProgress = sections.map((s) => ({
            moduleId: s.id,
            moduleName: s.title,
            progress:
              s.status === 'completed' ? 100 : s.status === 'current' ? 50 : 0,
            completedLessons: s.status === 'completed' ? s.topics.length : 0,
            totalLessons: s.topics.length || 1,
          }));
        }
      }
    }

    return {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      email: student.email,
      phone: student.phone ?? undefined,
      isActive: student.isActive,
      classId: student.classId ?? '',
      className: student.className ?? '',
      teacherName,
      teacherPhone,
      teacherEmail,
      attendanceRate,
      passRate,
      avgScore,
      avgHomeworkScore,
      homeworkSubmittedCount,
      homeworkTotalCount,
      completedExamCount,
      upcomingExamCount,
      programProgress,
      lastExamScore: lastAttempt?.percentage ?? undefined,
      lastExamTitle: lastExam?.title ?? undefined,
      lastExamDate: lastAttempt?.submittedAt?.toISOString() ?? undefined,
      recentExams,
      examResults: full ? (examResults ?? []) : undefined,
      homeworkList: full ? homeworkList : undefined,
      attendanceDays: full ? (attendanceDays ?? []) : undefined,
      moduleProgress: full ? moduleProgress : undefined,
      attendanceSummary,
      examTrend,
    };
  }

  /**
   * Build monthly average score trend for last 6 months.
   * Returns array of { month: "Yan", score: 85 }
   */
  private buildExamTrend(
    gradedAttempts: ExamAttempt[],
  ): Array<{ month: string; score: number }> {
    const AZ_MONTHS = [
      'Yan',
      'Fev',
      'Mar',
      'Apr',
      'May',
      'İyn',
      'İyl',
      'Avq',
      'Sen',
      'Okt',
      'Noy',
      'Dek',
    ];
    const now = new Date();
    const result: Array<{ month: string; score: number }> = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthAttempts = gradedAttempts.filter((attempt) => {
        if (!attempt.submittedAt) return false;
        const am = `${attempt.submittedAt.getFullYear()}-${String(attempt.submittedAt.getMonth() + 1).padStart(2, '0')}`;
        return am === yearMonth;
      });

      if (monthAttempts.length > 0) {
        const avg = Math.round(
          monthAttempts.reduce(
            (sum, attempt) => sum + (attempt.percentage ?? 0),
            0,
          ) / monthAttempts.length,
        );
        result.push({ month: AZ_MONTHS[d.getMonth()], score: avg });
      } else {
        result.push({ month: AZ_MONTHS[d.getMonth()], score: 0 });
      }
    }

    return result;
  }

  async getChildren(user: User) {
    const parent = await this.getParentOrThrow(user);
    if (parent.childrenIds.length === 0) return { data: [] };

    const students = await this.studentRepo.find({
      where: { id: In(parent.childrenIds) },
    });

    const data = await Promise.all(
      students.map((student) => this.buildChildSummary(student, false)),
    );
    return { data };
  }

  async getChild(childId: string, user: User) {
    const parent = await this.getParentOrThrow(user);
    const student = await this.getChildOrThrow(childId, parent);
    const summary = await this.buildChildSummary(student, true);
    return { data: summary };
  }

  async getChildMaterials(childId: string, user: User) {
    const parent = await this.getParentOrThrow(user);
    const student = await this.getChildOrThrow(childId, parent);

    if (!student.classId) return { data: [] };

    const materials = await this.materialRepo
      .createQueryBuilder('m')
      .where(':classId = ANY(m.class_ids)', { classId: student.classId })
      .andWhere('m.is_published = true')
      .orderBy('m.created_at', 'DESC')
      .getMany();

    const data = materials.map((m) => ({
      id: m.id,
      title: m.title,
      type: m.fileType ?? 'FILE',
      subject: m.categoryId,
      className: student.className ?? '',
      sharedAt:
        m.createdAt instanceof Date
          ? m.createdAt.toISOString()
          : String(m.createdAt),
      fileUrl: m.fileUrl ?? undefined,
      linkUrl: m.linkUrl ?? undefined,
      description: m.description ?? undefined,
    }));

    return { data };
  }

  async getChildBehavior(_childId: string, user: User) {
    await this.getParentOrThrow(user);
    return { data: [] };
  }

  async getChildReportCards(childId: string, user: User) {
    const parent = await this.getParentOrThrow(user);
    await this.getChildOrThrow(childId, parent);

    const data = await this.reportRepo.find({
      where: { studentId: childId, status: 'sent' },
      order: { year: 'DESC', month: 'DESC' },
    });

    return { data };
  }

  async getChildExams(childId: string, user: User) {
    const parent = await this.getParentOrThrow(user);
    const student = await this.getChildOrThrow(childId, parent);

    const allAttempts = await this.attemptRepo.find({
      where: { studentId: student.id },
      order: { submittedAt: 'DESC' },
    });

    const examIds = [...new Set(allAttempts.map((a) => a.examId))];
    const examEntities =
      examIds.length > 0
        ? await this.examRepo.find({ where: { id: In(examIds) } })
        : [];
    const examMap = new Map(examEntities.map((e) => [e.id, e]));

    const passingScore = 50;
    const data = allAttempts
      .filter((a) => a.status !== ExamAttemptStatus.IN_PROGRESS)
      .map((a) => {
        const exam = examMap.get(a.examId);
        return {
          id: a.id,
          title: exam?.title ?? 'İmtahan',
          score: a.score ?? 0,
          totalPoints: exam?.totalPoints ?? 100,
          percentage: a.percentage ?? 0,
          passed: (a.percentage ?? 0) >= passingScore,
          status: a.status,
          submittedAt: a.submittedAt?.toISOString() ?? null,
          subject: exam?.title ?? '',
        };
      });

    return { data };
  }

  async getChildHomework(childId: string, user: User) {
    const parent = await this.getParentOrThrow(user);
    const student = await this.getChildOrThrow(childId, parent);

    if (!student.classId) return { data: [] };

    const now = new Date();
    const classAssignments2 = await this.hwAssignmentRepo
      .createQueryBuilder('a')
      .where(':classId = ANY(a.class_ids)', { classId: student.classId })
      .getMany();

    const classHwIds2 = [
      ...new Set(classAssignments2.map((a) => a.homeworkId)),
    ];
    const classHomeworkRaw2 =
      classHwIds2.length > 0
        ? await this.homeworkRepo.find({ where: { id: In(classHwIds2) } })
        : [];
    const classHomework = classHomeworkRaw2.map((hw) => ({
      ...hw,
      dueDate:
        classAssignments2.find((a) => a.homeworkId === hw.id)?.dueDate ?? null,
    }));

    const hwIds = classHomework.map((h) => h.id);
    const submissions =
      hwIds.length > 0
        ? await this.submissionRepo.find({
            where: { studentId: student.id, homeworkId: In(hwIds) },
          })
        : [];

    const submissionMap = new Map(submissions.map((s) => [s.homeworkId, s]));

    const data = classHomework.map((hw) => {
      const sub = submissionMap.get(hw.id);
      let status: 'pending' | 'submitted' | 'graded' | 'late' = 'pending';
      if (sub) {
        if (sub.status === 'CHECKED' || sub.status === 'COMPLETED') status = 'graded';
        else if (sub.isLate || sub.status === 'LATE') status = 'late';
        else status = 'submitted';
      } else if (hw.dueDate && hw.dueDate < now) {
        status = 'late';
      }
      return {
        id: sub?.id ?? hw.id,
        homeworkId: hw.id,
        title: hw.title,
        dueDate: hw.dueDate ? hw.dueDate.toISOString() : '',
        status,
        score: sub?.score ?? undefined,
        maxScore: hw.maxScore,
        feedback: sub?.feedback ?? undefined,
        submittedAt: sub?.submittedAt?.toISOString() ?? undefined,
      };
    });

    return { data };
  }

  async getChildAttendance(childId: string, user: User) {
    const parent = await this.getParentOrThrow(user);
    const student = await this.getChildOrThrow(childId, parent);

    const records = await this.attendanceRepo.find({
      where: { studentId: student.id },
      order: { date: 'DESC' },
    });

    const data = records.map((r) => ({
      id: r.id,
      date: r.date,
      status: r.status,
      note: r.note ?? undefined,
      classId: r.classId,
    }));

    return { data };
  }
}
