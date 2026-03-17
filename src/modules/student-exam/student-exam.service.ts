import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Exam } from '../exam/entities/exam.entity';
import { ExamQuestion } from '../exam/entities/exam-question.entity';
import { ExamAssignment } from '../exam/entities/exam-assignment.entity';
import { ExamAttempt } from '../exam/entities/exam-attempt.entity';
import { ExamRetry } from '../exam/entities/exam-retry.entity';
import { Question } from '../question-bank/entities/question.entity';
import { Student } from '../student/entities/student.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { User } from '../../users/user.entity';
import { ExamAttemptStatus, QuestionType } from '../../shared/types/enums';
import { SaveAnswerDto } from './dto/student-exam.dto';

// ── Types ──────────────────────────────────────────────────────────────────────

interface AttemptAnswerEntry {
  questionId: string;
  answer: Record<string, unknown>;
  isFlagged?: boolean;
  timeSpent?: number;
  earned?: number;
  correct?: boolean | null;
  modelAnswer?: string;
  feedback?: string;
}

// ── Auto-grading ────────────────────────────────────────────────────────────────

function autoGrade(
  question: Question,
  studentAnswer: Record<string, unknown>,
  points: number,
): { earned: number; isAutoGraded: boolean } {
  if (!studentAnswer || Object.keys(studentAnswer).length === 0) {
    return { earned: 0, isAutoGraded: true };
  }

  switch (question.type) {
    case QuestionType.MCQ: {
      const correct = (question.correctAnswer as { correctOptionId?: string })
        .correctOptionId;
      const selected = studentAnswer.selectedOptionId as string | undefined;
      return { earned: selected === correct ? points : 0, isAutoGraded: true };
    }

    case QuestionType.TRUE_FALSE: {
      const ca = question.correctAnswer as { correct?: boolean; isTrue?: boolean };
      const correct = ca.correct ?? ca.isTrue;
      const selected = (studentAnswer.answer ?? studentAnswer.value) as boolean | undefined;
      return { earned: selected === correct ? points : 0, isAutoGraded: true };
    }

    case QuestionType.MULTI_SELECT: {
      const correctIds = new Set(
        (question.correctAnswer as { correctOptionIds?: string[] })
          .correctOptionIds ?? [],
      );
      const selectedIds = new Set(
        (studentAnswer.selectedOptionIds ?? []) as string[],
      );
      const isCorrect =
        correctIds.size === selectedIds.size &&
        [...correctIds].every((id) => selectedIds.has(id));
      return { earned: isCorrect ? points : 0, isAutoGraded: true };
    }

    case QuestionType.FILL_BLANK: {
      type BlankDef = {
        index: number;
        answers: string[];
        caseSensitive: boolean;
      };
      const blanks =
        (question.correctAnswer as { blanks?: BlankDef[] }).blanks ?? [];
      if (blanks.length === 0) return { earned: 0, isAutoGraded: true };
      const studentBlanks = (studentAnswer.blanks ?? []) as Array<{
        index: number;
        value: string;
      }>;
      const pointsPerBlank = points / blanks.length;
      let earned = 0;
      for (const blank of blanks) {
        const sb = studentBlanks.find((b) => b.index === blank.index);
        if (sb) {
          const match = blank.caseSensitive
            ? blank.answers.includes(sb.value)
            : blank.answers.some(
                (a) => a.toLowerCase() === (sb.value ?? '').toLowerCase(),
              );
          if (match) earned += pointsPerBlank;
        }
      }
      return { earned: parseFloat(earned.toFixed(2)), isAutoGraded: true };
    }

    case QuestionType.ORDERING: {
      const correctOrder =
        (question.correctAnswer as { correctOrder?: string[] }).correctOrder ??
        [];
      const selectedOrder = (studentAnswer.order ?? []) as string[];
      const isCorrect =
        correctOrder.length === selectedOrder.length &&
        correctOrder.every((id, i) => id === selectedOrder[i]);
      return { earned: isCorrect ? points : 0, isAutoGraded: true };
    }

    case QuestionType.MATCHING: {
      const correctPairs =
        (question.correctAnswer as { pairs?: Array<{ left: string; right: string }> })?.pairs ?? [];
      if (correctPairs.length === 0) return { earned: 0, isAutoGraded: true };
      const studentPairs = (studentAnswer.pairs ?? []) as Array<{ left: string; right: string }>;
      const pointsPerPair = points / correctPairs.length;
      let earned = 0;
      for (const cp of correctPairs) {
        const sp = studentPairs.find((p) => p.left === cp.left);
        if (sp && sp.right === cp.right) earned += pointsPerPair;
      }
      return { earned: parseFloat(earned.toFixed(2)), isAutoGraded: true };
    }

    case QuestionType.SHORT_ANSWER:
    case QuestionType.ESSAY:
      return { earned: 0, isAutoGraded: false };

    default:
      return { earned: 0, isAutoGraded: false };
  }
}

// ── Sanitize question for student (strip correctAnswer + isCorrect from options) ──

function sanitizeQuestion(
  question: Question,
  shuffleOptions = false,
): Record<string, unknown> {
  const { correctAnswer: _ca, ...rest } = question as any as Record<
    string,
    unknown
  >;
  void _ca;
  let options = Array.isArray(rest.options)
    ? (
        rest.options as Array<{ id: string; text: string; isCorrect?: boolean }>
      ).map(({ isCorrect: _ic, ...opt }) => {
        void _ic;
        return opt;
      })
    : [];

  if (shuffleOptions && options.length > 1) {
    options = [...options].sort(() => Math.random() - 0.5);
  }

  // MATCHING: expose left items + shuffled rights without revealing correct mapping
  if (question.type === QuestionType.MATCHING) {
    const pairs =
      (_ca as { pairs?: Array<{ left: string; right: string }> })?.pairs ?? [];
    const shuffledRights = [...pairs.map((p) => p.right)].sort(
      () => Math.random() - 0.5,
    );
    return {
      ...rest,
      options,
      matchingLeftItems: pairs.map((p) => p.left),
      matchingRightItems: shuffledRights,
    };
  }

  return { ...rest, options };
}

// ── Service ────────────────────────────────────────────────────────────────────

@Injectable()
export class StudentExamService {
  constructor(
    @InjectRepository(Exam) private examRepo: Repository<Exam>,
    @InjectRepository(ExamQuestion)
    private examQuestionRepo: Repository<ExamQuestion>,
    @InjectRepository(ExamAssignment)
    private assignmentRepo: Repository<ExamAssignment>,
    @InjectRepository(ExamAttempt) private attemptRepo: Repository<ExamAttempt>,
    @InjectRepository(ExamRetry) private retryRepo: Repository<ExamRetry>,
    @InjectRepository(Question) private questionRepo: Repository<Question>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(AttendanceRecord)
    private attendanceRepo: Repository<AttendanceRecord>,
  ) {}

  // ── GET /student/exams ────────────────────────────────────────────────────────

  async getAssignments(user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;
    const classId = student?.classId ?? null;

    // Find assignments for this student's class or directly for this student
    const where = classId
      ? [
          { targetType: 'class', classId },
          { targetType: 'student', studentId },
        ]
      : [{ targetType: 'student', studentId }];

    const allAssignments = await this.assignmentRepo.find({ where });

    // Deduplicate: keep one assignment per examId — prefer the one with latest endDate
    const assignmentByExam = new Map<string, typeof allAssignments[0]>();
    for (const a of allAssignments) {
      const existing = assignmentByExam.get(a.examId);
      if (!existing || a.endDate > existing.endDate) {
        assignmentByExam.set(a.examId, a);
      }
    }
    const assignments = [...assignmentByExam.values()];

    const now = new Date();
    const result = [];

    for (const assignment of assignments) {
      const exam = await this.examRepo.findOne({
        where: { id: assignment.examId },
      });
      if (!exam) continue;

      // Get student attempts for this exam
      const attempts = await this.attemptRepo.find({
        where: { examId: exam.id, studentId },
        order: { attemptNumber: 'ASC' },
      });

      // Get active retry permission
      const retryPermission = await this.retryRepo.findOne({
        where: { examId: exam.id, studentId, status: 'granted' },
      });

      // Best-attempt logic: show active attempt if in-progress, else best completed
      const activeAttempt =
        attempts.find((a) => a.status === ExamAttemptStatus.IN_PROGRESS) ??
        null;
      const completedAttempts = attempts.filter(
        (a) =>
          a.status === ExamAttemptStatus.GRADED ||
          a.status === ExamAttemptStatus.SUBMITTED,
      );
      const bestCompleted = completedAttempts.reduce<ExamAttempt | null>(
        (best, a) => {
          if (!best) return a;
          return (a.percentage ?? 0) > (best.percentage ?? 0) ? a : best;
        },
        null,
      );
      // Always show best completed score; active attempt only if no completed exists
      const displayAttempt = bestCompleted ?? activeAttempt ?? null;

      // Calculate status
      let status: string;
      if (activeAttempt) {
        status = 'in_progress';
      } else if (bestCompleted?.status === ExamAttemptStatus.GRADED) {
        status = 'graded';
      } else if (bestCompleted?.status === ExamAttemptStatus.SUBMITTED) {
        status = 'submitted';
      } else if (now < assignment.startDate) {
        status = 'upcoming';
      } else if (now > assignment.endDate && !bestCompleted) {
        status = 'expired';
      } else {
        status = 'available';
      }

      // Can start if: within date range AND (attempts remaining OR valid retry)
      const hasRetry =
        !!retryPermission &&
        retryPermission.status === 'granted' &&
        new Date(retryPermission.deadline) > now;
      const attemptsUsed = attempts.filter(
        (a) => a.status !== ExamAttemptStatus.IN_PROGRESS,
      ).length;
      const canStart =
        !activeAttempt &&
        now >= assignment.startDate &&
        now <= assignment.endDate &&
        (attemptsUsed < exam.maxAttempts || hasRetry);

      // When a retry is active and the student can start again, override status
      // so the card shows "Hazır" badge instead of "Qiymətləndirilib"/"Göndərilib"
      if (canStart && hasRetry) {
        status = 'available';
      }

      result.push({
        id: assignment.id,
        examId: exam.id,
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          duration: exam.duration,
          passingScore: exam.passingScore,
          questionCount: exam.questionCount,
          totalPoints: exam.totalPoints,
          maxAttempts: exam.maxAttempts,
        },
        startDate: assignment.startDate,
        endDate: assignment.endDate,
        canStart,
        status,
        attempt: displayAttempt
          ? {
              id: displayAttempt.id,
              status: displayAttempt.status,
              score: displayAttempt.score,
              totalPoints: exam.totalPoints,
              percentage: displayAttempt.percentage,
              submittedAt: displayAttempt.submittedAt?.toISOString() ?? null,
            }
          : null,
        allAttempts: attempts.map((a, i) => ({
          id: a.id,
          attemptNumber: a.attemptNumber ?? attempts.length - i,
          status: a.status,
          score: a.score,
          totalPoints: exam.totalPoints,
          percentage: a.percentage,
          startedAt: a.startedAt?.toISOString() ?? null,
          submittedAt: a.submittedAt?.toISOString() ?? null,
          isBest: bestCompleted?.id === a.id,
        })),
        attemptCount: attempts.length,
        bestScore: bestCompleted?.score ?? null,
        bestPercentage: bestCompleted?.percentage ?? null,
        retryPermission: retryPermission
          ? {
              id: retryPermission.id,
              deadline: retryPermission.deadline,
              teacherNote: retryPermission.teacherNote,
              retryType: retryPermission.retryType,
              status: retryPermission.status,
            }
          : null,
      });
    }

    return { data: result };
  }

  // ── POST /student/exams/:assignmentId/start ───────────────────────────────────

  async startAttempt(assignmentId: string, user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;
    const classId = student?.classId ?? null;

    const assignment = await this.assignmentRepo.findOne({
      where: { id: assignmentId },
    });
    if (!assignment) throw new NotFoundException('Tapşırıq tapılmadı');

    // Verify student has access to this assignment
    const hasAccess =
      (assignment.targetType === 'class' && assignment.classId === classId) ||
      (assignment.targetType === 'student' &&
        assignment.studentId === studentId);
    if (!hasAccess)
      throw new ForbiddenException('Bu imtahana giriş icazəniz yoxdur');

    const exam = await this.examRepo.findOne({
      where: { id: assignment.examId },
    });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');

    const now = new Date();
    if (now < assignment.startDate)
      throw new BadRequestException('İmtahan hələ başlamayıb');
    if (now > assignment.endDate)
      throw new BadRequestException('İmtahan müddəti bitib');

    // Check if already in progress
    const inProgress = await this.attemptRepo.findOne({
      where: {
        examId: exam.id,
        studentId,
        status: ExamAttemptStatus.IN_PROGRESS,
      },
    });
    if (inProgress) {
      // Resume existing attempt — load questions and return
      return this.buildAttemptSession(inProgress, exam);
    }

    // Check attempts remaining
    const completedAttempts = await this.attemptRepo.count({
      where: { examId: exam.id, studentId },
    });

    const retryPermission = await this.retryRepo.findOne({
      where: { examId: exam.id, studentId, status: 'granted' },
    });
    const hasRetry =
      !!retryPermission && new Date(retryPermission.deadline) > now;

    if (completedAttempts >= exam.maxAttempts && !hasRetry) {
      throw new BadRequestException('İmtahan cəhdi hüquqlarınız bitib');
    }

    // If retry with previousResultAction=delete, remove prior completed attempts
    if (hasRetry && retryPermission?.previousResultAction === 'delete') {
      await this.attemptRepo.delete({
        examId: exam.id,
        studentId,
        status: In([ExamAttemptStatus.GRADED, ExamAttemptStatus.SUBMITTED]),
      });
    }

    // Create new attempt
    const attempt = await this.attemptRepo.save(
      this.attemptRepo.create({
        examId: exam.id,
        studentId,
        attemptNumber: completedAttempts + 1,
        status: ExamAttemptStatus.IN_PROGRESS,
        startedAt: now,
        submittedAt: null,
        score: null,
        percentage: null,
        answers: [],
        activityLog: null,
        integrityScore: null,
      }),
    );

    return this.buildAttemptSession(attempt, exam);
  }

  private async buildAttemptSession(attempt: ExamAttempt, exam: Exam) {
    const examQuestions = await this.examQuestionRepo.find({
      where: { examId: exam.id },
      relations: ['question'],
      order: { order: 'ASC' },
    });

    let questions = examQuestions;

    // Shuffle questions if needed
    if (exam.shuffleQuestions) {
      questions = [...examQuestions].sort(() => Math.random() - 0.5);
    }

    // Build question payload — strip correctAnswer + isCorrect from options, shuffle options if needed
    const sanitizedQuestions = questions.map((eq) => ({
      id: eq.id,
      examId: eq.examId,
      questionId: eq.questionId,
      order: eq.order,
      points: eq.points,
      question: sanitizeQuestion(eq.question, exam.shuffleOptions),
    }));

    return {
      data: {
        attemptId: attempt.id,
        exam: {
          id: exam.id,
          title: exam.title,
          duration: exam.duration,
          passingScore: exam.passingScore,
          allowBackNavigation: exam.allowBackNavigation,
          shuffleQuestions: exam.shuffleQuestions,
          shuffleOptions: exam.shuffleOptions,
          showResults: exam.showResults,
          showCorrectAnswers: exam.showCorrectAnswers,
          questions: sanitizedQuestions,
          proctorConfig: exam.proctorConfig ?? null,
        },
      },
    };
  }

  // ── GET /student/exams/:attemptId/session ─────────────────────────────────────

  async getSession(attemptId: string, user: User) {
    const student = await this.studentRepo.findOne({ where: { userId: user.id } });
    const studentId = student?.id ?? user.id;

    const attempt = await this.attemptRepo.findOne({ where: { id: attemptId } });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');
    if (attempt.studentId !== studentId) throw new ForbiddenException('İcazə yoxdur');
    if (attempt.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Bu imtahan artıq tamamlanıb');
    }

    const exam = await this.examRepo.findOne({ where: { id: attempt.examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');

    return this.buildAttemptSession(attempt, exam);
  }

  // ── PUT /student/exams/:attemptId/answer ──────────────────────────────────────

  async saveAnswer(attemptId: string, dto: SaveAnswerDto, user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;

    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');
    if (attempt.studentId !== studentId)
      throw new ForbiddenException('İcazə yoxdur');
    if (attempt.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Bu imtahan artıq tamamlanıb');
    }

    // ── Time enforcement: auto-submit if duration + 30s grace exceeded ──
    const exam = await this.examRepo.findOne({ where: { id: attempt.examId } });
    if (exam && attempt.startedAt) {
      const elapsedMs = Date.now() - new Date(attempt.startedAt).getTime();
      const limitMs = exam.duration * 60 * 1000 + 30_000;
      if (elapsedMs > limitMs) {
        return this.submitAttempt(attemptId, user);
      }
    }

    // Upsert answer in JSONB array
    const answers = (attempt.answers ?? []) as AttemptAnswerEntry[];
    const idx = answers.findIndex((a) => a.questionId === dto.questionId);
    const entry: AttemptAnswerEntry = {
      questionId: dto.questionId,
      answer: dto.answer,
      isFlagged: dto.isFlagged ?? false,
    };

    if (idx >= 0) {
      answers[idx] = entry;
    } else {
      answers.push(entry);
    }

    attempt.answers = answers as unknown as typeof attempt.answers;
    await this.attemptRepo.save(attempt);
    return { data: { saved: true } };
  }

  // ── POST /student/exams/:attemptId/submit ─────────────────────────────────────

  async submitAttempt(attemptId: string, user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;

    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');
    if (attempt.studentId !== studentId)
      throw new ForbiddenException('İcazə yoxdur');
    if (attempt.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Bu imtahan artıq göndərilib');
    }

    const exam = await this.examRepo.findOne({ where: { id: attempt.examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');

    const examQuestions = await this.examQuestionRepo.find({
      where: { examId: exam.id },
      relations: ['question'],
    });

    // answers are keyed by ExamQuestion.id (from the frontend) — build dual map
    const rawAnswers = (attempt.answers ?? []) as AttemptAnswerEntry[];
    const answerByExamQId = new Map(rawAnswers.map((a) => [a.questionId, a]));

    let totalEarned = 0;
    const enrichedAnswers: AttemptAnswerEntry[] = [];

    for (const eq of examQuestions) {
      // Frontend sends ExamQuestion.id; fall back to Question FK id for old data
      const studentEntry =
        answerByExamQId.get(eq.id) ?? answerByExamQId.get(eq.questionId);
      const studentAnswer = (studentEntry?.answer ?? {}) as Record<string, unknown>;
      const { earned, isAutoGraded } = autoGrade(
        eq.question,
        studentAnswer,
        eq.points,
      );
      totalEarned += earned;

      enrichedAnswers.push({
        questionId: eq.id,        // normalise to ExamQuestion.id
        answer: studentAnswer,
        isFlagged: studentEntry?.isFlagged ?? false,
        timeSpent: studentEntry?.timeSpent,
        earned: isAutoGraded ? earned : undefined,
        correct: isAutoGraded ? earned >= eq.points : undefined,
      });
    }

    const totalPoints =
      exam.totalPoints ||
      examQuestions.reduce((sum, examQuestion) => sum + examQuestion.points, 0);
    const percentage =
      totalPoints > 0 ? Math.round((totalEarned / totalPoints) * 100) : 0;
    const passed = percentage >= exam.passingScore;

    // Mark any active retry as used
    const retryPermission = await this.retryRepo.findOne({
      where: { examId: exam.id, studentId, status: 'granted' },
    });
    if (retryPermission) {
      await this.retryRepo.update(retryPermission.id, { status: 'used' });
    }

    // Auto-grade check: if ALL questions are auto-gradeable → set GRADED immediately
    const MANUAL_GRADE_TYPES = new Set<QuestionType>([
      QuestionType.ESSAY,
      QuestionType.SHORT_ANSWER,
    ]);
    const hasManualGrading = examQuestions.some((eq) =>
      MANUAL_GRADE_TYPES.has(eq.question?.type as QuestionType),
    );
    const finalStatus = hasManualGrading
      ? ExamAttemptStatus.SUBMITTED
      : ExamAttemptStatus.GRADED;

    attempt.status = finalStatus;
    attempt.submittedAt = new Date();
    attempt.score = Math.round(totalEarned);
    attempt.percentage = percentage;
    attempt.answers = enrichedAnswers as unknown as typeof attempt.answers;
    attempt.isCanonical = true;

    // Clear canonical from all previous attempts for this student+exam
    await this.attemptRepo.update({ examId: exam.id, studentId }, { isCanonical: false });
    await this.attemptRepo.save(attempt);

    return {
      data: {
        attemptId: attempt.id,
        score: totalEarned,
        totalPoints,
        passed,
        status: finalStatus,
      },
    };
  }

  // ── GET /student/exams/:attemptId/result ──────────────────────────────────────

  async getResult(attemptId: string, user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;

    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');
    if (attempt.studentId !== studentId)
      throw new ForbiddenException('İcazə yoxdur');
    if (attempt.status === ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('İmtahan hələ davam edir');
    }

    const exam = await this.examRepo.findOne({ where: { id: attempt.examId } });
    if (!exam) throw new NotFoundException('İmtahan tapılmadı');

    const examQuestions = await this.examQuestionRepo.find({
      where: { examId: exam.id },
      relations: ['question'],
      order: { order: 'ASC' },
    });

    const storedAnswers = (attempt.answers ?? []) as AttemptAnswerEntry[];
    // answers may be keyed by ExamQuestion.id or Question FK id
    const answerByExamQId = new Map(storedAnswers.map((a) => [a.questionId, a]));

    const totalPoints =
      exam.totalPoints ||
      examQuestions.reduce((sum, examQuestion) => sum + examQuestion.points, 0);

    const isCompleted = [
      ExamAttemptStatus.GRADED,
      ExamAttemptStatus.SUBMITTED,
    ].includes(attempt.status as ExamAttemptStatus);

    const questions = examQuestions.map((eq) => {
      const studentEntry =
        answerByExamQId.get(eq.id) ?? answerByExamQId.get(eq.questionId);
      const studentAnswer = (studentEntry?.answer ?? {}) as Record<string, unknown>;
      // Use stored earned if available (set during submit), otherwise recalculate
      const earned =
        studentEntry?.earned != null
          ? studentEntry.earned
          : autoGrade(eq.question, studentAnswer, eq.points).earned;

      // Derive correct for MCQ when not stored
      const correctAnswer = eq.question.correctAnswer as Record<string, unknown> | null;
      const correctOptionId = correctAnswer?.correctOptionId as string | undefined;
      let correct: boolean | null = studentEntry?.correct ?? null;
      if (
        correct === null &&
        isCompleted &&
        eq.question.type === QuestionType.MCQ &&
        studentAnswer
      ) {
        const selected = studentAnswer.selectedOptionId as string | undefined;
        correct = !!selected && selected === correctOptionId;
      }

      // Expose correctAnswer and isCorrect only when showCorrectAnswers is true
      let questionData: Record<string, unknown>;
      if (exam.showCorrectAnswers) {
        const correctOptionIdsSet = new Set<string>(
          (correctAnswer?.correctOptionIds as string[] | undefined) ?? [],
        );
        questionData = {
          ...(eq.question as unknown as Record<string, unknown>),
          correctAnswer: eq.question.correctAnswer,
          options: (
            (eq.question.options ?? []) as unknown as Array<{ id: string; text: string }>
          ).map((opt) => ({
            id: opt.id,
            text: opt.text,
            isCorrect:
              eq.question.type === QuestionType.MULTI_SELECT
                ? correctOptionIdsSet.has(opt.id)
                : opt.id === correctOptionId,
          })),
        };
      } else {
        questionData = sanitizeQuestion(eq.question);
      }

      return {
        id: eq.id,
        questionId: eq.questionId,
        points: eq.points,
        earned,
        correct,
        isFlagged: studentEntry?.isFlagged ?? false,
        question: questionData,
        studentAnswer,
        feedback: studentEntry?.feedback ?? null,
        modelAnswer: studentEntry?.modelAnswer ?? null,
      };
    });

    // Recalculate final score from questions (handles old attempts with score=0)
    const calculatedScore = questions.reduce((sum, q) => sum + (q.earned ?? 0), 0);
    const finalScore = (attempt.score != null && attempt.score > 0)
      ? attempt.score
      : calculatedScore;
    const finalPct = totalPoints > 0
      ? Math.round((finalScore / totalPoints) * 100)
      : (attempt.percentage ?? 0);
    const passed = finalPct >= exam.passingScore;

    // Build answers record keyed by ExamQuestion.id
    const answersRecord: Record<string, Record<string, unknown>> = {};
    for (const a of storedAnswers) {
      answersRecord[a.questionId] = a.answer;
    }

    return {
      data: {
        attemptId: attempt.id,
        examId: attempt.examId,
        exam: {
          title: exam.title,
          passingScore: exam.passingScore,
          showCorrectAnswers: exam.showCorrectAnswers,
        },
        score: finalScore,
        totalPoints,
        passed,
        status: attempt.status,
        submittedAt: attempt.submittedAt,
        questions,
        answers: answersRecord,
      },
    };
  }

  // ── GET /student/stats ────────────────────────────────────────────────────────

  async getStats(user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;
    const classId = student?.classId ?? null;

    const now = new Date();

    // Find all assignments accessible to this student
    const where = classId
      ? [
          { targetType: 'class', classId },
          { targetType: 'student', studentId },
        ]
      : [{ targetType: 'student', studentId }];
    const assignments = await this.assignmentRepo.find({ where });

    // Get all attempts for this student
    const allAttempts = await this.attemptRepo.find({
      where: { studentId },
      order: { submittedAt: 'DESC' },
    });

    // Count upcoming (no attempt, endDate in future)
    const completedAttemptExamIds = new Set(
      allAttempts
        .filter((attempt) => attempt.status !== ExamAttemptStatus.IN_PROGRESS)
        .map((attempt) => attempt.examId),
    );

    const upcomingExamCount = assignments.filter(
      (assignment) =>
        assignment.endDate > now &&
        !completedAttemptExamIds.has(assignment.examId),
    ).length;

    const completedAttempts = allAttempts.filter(
      (attempt) => attempt.status !== ExamAttemptStatus.IN_PROGRESS,
    );
    const completedExamCount = completedAttempts.length;

    // Average score
    const scoredAttempts = completedAttempts.filter(
      (attempt) => attempt.percentage !== null,
    );
    const avgScore =
      scoredAttempts.length > 0
        ? Math.round(
            scoredAttempts.reduce(
              (sum, attempt) => sum + (attempt.percentage ?? 0),
              0,
            ) / scoredAttempts.length,
          )
        : 0;

    // Attendance rate
    const attendanceRecords = await this.attendanceRepo.find({
      where: { studentId },
    });
    const totalAttended = attendanceRecords.filter(
      (record) =>
        record.status === 'PRESENT' ||
        record.status === 'LATE' ||
        record.status === 'EXCUSED',
    ).length;
    const attendanceRate =
      attendanceRecords.length > 0
        ? Math.round((totalAttended / attendanceRecords.length) * 100)
        : 100;

    // Recent results (last 5 submitted attempts)
    const recentAttempts = completedAttempts.slice(0, 5);
    const recentResults = await Promise.all(
      recentAttempts.map(async (attempt) => {
        const exam = await this.examRepo.findOne({
          where: { id: attempt.examId },
        });
        const totalPoints = exam?.totalPoints ?? 100;
        return {
          examId: attempt.examId,
          title: exam?.title ?? 'İmtahan',
          score: attempt.score ?? 0,
          totalPoints,
          passed: (attempt.percentage ?? 0) >= (exam?.passingScore ?? 50),
          submittedAt: attempt.submittedAt?.toISOString() ?? '',
          subject: 'Riyaziyyat',
        };
      }),
    );

    return {
      data: {
        upcomingExamCount,
        completedExamCount,
        avgScore,
        attendanceRate,
        recentResults,
      },
    };
  }

  // ── POST /student/exams/:attemptId/proctor-event ──────────────────────────────

  async logProctorEvent(
    attemptId: string,
    event: {
      type: string;
      message: string;
      timestamp: string;
      severity: string;
      detail?: string;
    },
    user: User,
  ) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    const studentId = student?.id ?? user.id;

    const attempt = await this.attemptRepo.findOne({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Cəhd tapılmadı');
    if (attempt.studentId !== studentId)
      throw new ForbiddenException('İcazə yoxdur');
    if (attempt.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new UnprocessableEntityException('İmtahan artıq tamamlanıb');
    }

    interface ActivityLogEvent {
      type: string;
      severity?: string;
      serverTimestamp?: string;
      [key: string]: unknown;
    }
    interface ActivityLog {
      events: ActivityLogEvent[];
    }

    const rawLog = attempt.activityLog as ActivityLog | null;
    const log: ActivityLog = rawLog ?? { events: [] };
    if (!Array.isArray(log.events)) log.events = [];
    log.events.push({
      ...event,
      serverTimestamp: new Date().toISOString(),
    } as ActivityLogEvent);

    // Re-calculate integrity score — severity-based (matches frontend)
    let integrityScore = 100;
    for (const logEvent of log.events) {
      switch (logEvent.severity) {
        case 'critical': integrityScore -= 25; break;
        case 'high':     integrityScore -= 15; break;
        case 'medium':   integrityScore -= 5;  break;
        case 'low':      integrityScore -= 2;  break;
      }
    }
    integrityScore = Math.max(0, Math.min(100, integrityScore));

    await this.attemptRepo.update(attemptId, {
      activityLog: log as unknown as null,
      integrityScore,
    });

    return { data: { logged: true } };
  }

}
