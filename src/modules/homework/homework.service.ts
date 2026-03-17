import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Homework } from './entities/homework.entity';
import { HomeworkAssignment } from './entities/homework-assignment.entity';
import { HomeworkSubmission } from './entities/homework-submission.entity';
import { Student } from '../student/entities/student.entity';
import { Material } from '../material/entities/material.entity';
import { User } from '../../users/user.entity';
import { Role, NotificationType } from '../../shared/types/enums';
import { NotificationService } from '../notification/notification.service';
import {
  CreateHomeworkDto,
  GradeSubmissionDto,
  SubmitHomeworkDto,
  HomeworkFilterDto,
  AssignHomeworkDto,
} from './dto/homework.dto';

type EnrichedHomework = Homework & {
  assignments: HomeworkAssignment[];
  submittedCount: number;
  gradedCount: number;
  totalCount: number;
};

@Injectable()
export class HomeworkService {
  constructor(
    @InjectRepository(Homework) private hwRepo: Repository<Homework>,
    @InjectRepository(HomeworkAssignment)
    private assignmentRepo: Repository<HomeworkAssignment>,
    @InjectRepository(HomeworkSubmission)
    private subRepo: Repository<HomeworkSubmission>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(Material) private materialRepo: Repository<Material>,
    private notificationService: NotificationService,
  ) {}

  private enrich(
    hw: Homework,
    assignments: HomeworkAssignment[],
  ): EnrichedHomework {
    const hwAssignments = assignments.filter((a) => a.homeworkId === hw.id);
    return {
      ...hw,
      assignments: hwAssignments,
      submittedCount: hwAssignments.reduce((s, a) => s + a.submittedCount, 0),
      gradedCount: hwAssignments.reduce((s, a) => s + a.gradedCount, 0),
      totalCount: hwAssignments.reduce((s, a) => s + a.totalCount, 0),
    };
  }

  // GET /homework
  async findAll(
    user: User,
    filter: HomeworkFilterDto,
  ): Promise<{ data: EnrichedHomework[]; meta: unknown }> {
    const qb = this.hwRepo.createQueryBuilder('h');

    if (user.role === Role.TEACHER) {
      qb.where('h.teacher_id = :tid', { tid: user.id });
    } else if (user.role === Role.COURSE) {
      qb.where('h.organization_id = :orgId', { orgId: user.organizationId });
    }

    if (filter.status)
      qb.andWhere('h.status = :status', { status: filter.status });

    if (filter.classId) {
      const sub = this.assignmentRepo
        .createQueryBuilder('a')
        .select('a.homework_id')
        .where(':classId = ANY(a.class_ids)')
        .getQuery();
      qb.andWhere(`h.id IN (${sub})`, { classId: filter.classId });
    }

    qb.orderBy('h.created_at', 'DESC');

    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const [homeworks, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const hwIds = homeworks.map((h) => h.id);
    const assignments =
      hwIds.length > 0
        ? await this.assignmentRepo.find({ where: { homeworkId: In(hwIds) } })
        : [];

    return {
      data: homeworks.map((hw) => this.enrich(hw, assignments)),
      meta: {
        total,
        page,
        perPage: limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    };
  }

  // GET /homework/:id
  async findOne(id: string): Promise<{ data: EnrichedHomework }> {
    const hw = await this.hwRepo.findOne({ where: { id } });
    if (!hw) throw new NotFoundException('Tapşırıq tapılmadı');
    const assignments = await this.assignmentRepo.find({
      where: { homeworkId: id },
      order: { createdAt: 'DESC' },
    });
    return { data: this.enrich(hw, assignments) };
  }

  // POST /homework
  async create(
    dto: CreateHomeworkDto,
    user: User,
  ): Promise<{ data: EnrichedHomework }> {
    const hw = this.hwRepo.create({
      teacherId: user.id,
      teacherName: `${user.firstName} ${user.lastName}`,
      organizationId: user.organizationId ?? null,
      title: dto.title,
      description: dto.description ?? '',
      subject: dto.subject ?? null,
      submissionType: dto.submissionType ?? 'BOTH',
      attachments: (dto.attachments ?? []) as Homework['attachments'],
      sampleFiles: (dto.sampleFiles ?? []) as Homework['sampleFiles'],
      links: (dto.links ?? []) as Homework['links'],
      linkedMaterialIds: dto.linkedMaterialIds ?? [],
      linkedMaterials: (dto.linkedMaterials ?? []) as Homework['linkedMaterials'],
      maxScore: dto.maxScore,
      allowLate: dto.allowLate ?? true,
      latePenalty: dto.latePenalty ?? 0,
      difficulty: dto.difficulty ?? null,
      isImportant: dto.isImportant ?? false,
      autoReminder: dto.autoReminder ?? false,
      status: dto.status ?? 'ACTIVE',
    } as Partial<Homework>);

    const saved = await this.hwRepo.save(hw);
    return {
      data: { ...saved, assignments: [], submittedCount: 0, gradedCount: 0, totalCount: 0 },
    };
  }

  // PUT /homework/:id
  async update(
    id: string,
    dto: Partial<CreateHomeworkDto>,
  ): Promise<{ data: EnrichedHomework }> {
    const hw = await this.hwRepo.findOneOrFail({ where: { id } });
    Object.assign(hw, dto);
    const saved = await this.hwRepo.save(hw);
    const assignments = await this.assignmentRepo.find({
      where: { homeworkId: id },
    });
    return { data: this.enrich(saved, assignments) };
  }

  // DELETE /homework/:id
  async remove(id: string): Promise<{ data: null; message: string }> {
    await this.assignmentRepo.delete({ homeworkId: id });
    await this.hwRepo.delete(id);
    return { data: null, message: 'Tapşırıq silindi' };
  }

  // POST /homework/:id/duplicate
  async duplicate(id: string, _user: User): Promise<{ data: EnrichedHomework }> {
    const hw = await this.hwRepo.findOneOrFail({ where: { id } });
    const copy = this.hwRepo.create({
      ...hw,
      id: undefined,
      title: `${hw.title} (kopiya)`,
      status: 'ACTIVE',
      createdAt: undefined,
      updatedAt: undefined,
    } as Partial<Homework>);
    const saved = await this.hwRepo.save(copy);
    return {
      data: { ...saved, assignments: [], submittedCount: 0, gradedCount: 0, totalCount: 0 },
    };
  }

  // GET /homework/:id/assignments
  async getAssignments(
    homeworkId: string,
  ): Promise<{ data: HomeworkAssignment[] }> {
    return {
      data: await this.assignmentRepo.find({
        where: { homeworkId },
        order: { createdAt: 'DESC' },
      }),
    };
  }

  // POST /homework/:id/assign
  async assign(
    id: string,
    dto: AssignHomeworkDto,
    user: User,
  ): Promise<{ data: HomeworkAssignment }> {
    const hw = await this.hwRepo.findOneOrFail({ where: { id } });

    // Compute totalCount
    let totalCount = (dto.studentIds ?? []).length;
    if ((dto.classIds ?? []).length > 0) {
      const classStudentCount = await this.studentRepo
        .createQueryBuilder('s')
        .where('s.class_id IN (:...ids)', { ids: dto.classIds })
        .getCount();
      totalCount += classStudentCount;
    }

    const assignment = this.assignmentRepo.create({
      homeworkId: id,
      classIds: dto.classIds ?? [],
      classNames: [],
      studentIds: dto.studentIds ?? [],
      assignmentTargets: dto.assignmentTargets ?? [],
      assignedDate: dto.assignedDate ? new Date(dto.assignedDate) : null,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      totalCount,
      submittedCount: 0,
      gradedCount: 0,
      assignedBy: user.id,
      status: 'ACTIVE',
    } as Partial<HomeworkAssignment>);

    const saved = await this.assignmentRepo.save(assignment);

    // Auto-grant access: add assignment targets to each linked material
    if (hw.linkedMaterialIds?.length) {
      const materials = await this.materialRepo.find({
        where: { id: In(hw.linkedMaterialIds) },
      });
      const assignClassIds = dto.classIds ?? [];
      const assignStudentIds = dto.studentIds ?? [];
      for (const mat of materials) {
        let changed = false;
        for (const cid of assignClassIds) {
          if (!mat.classIds.includes(cid)) {
            mat.classIds = [...mat.classIds, cid];
            changed = true;
          }
        }
        for (const sid of assignStudentIds) {
          if (!mat.studentIds.includes(sid)) {
            mat.studentIds = [...mat.studentIds, sid];
            changed = true;
          }
        }
        if (changed) await this.materialRepo.save(mat);
      }
    }

    // Notify students
    const newClassIds = dto.classIds ?? [];
    const newStudentIds = dto.studentIds ?? [];
    const studentsToNotify: Student[] = [];
    if (newClassIds.length > 0) {
      studentsToNotify.push(
        ...(await this.studentRepo.find({
          where: { classId: In(newClassIds) },
        })),
      );
    }
    if (newStudentIds.length > 0) {
      studentsToNotify.push(
        ...(await this.studentRepo.find({ where: { id: In(newStudentIds) } })),
      );
    }
    const dueLabel = saved.dueDate
      ? saved.dueDate.toLocaleDateString('az-AZ')
      : '';
    for (const student of studentsToNotify) {
      if (student.userId) {
        void this.notificationService.create({
          userId: student.userId,
          type: NotificationType.HOMEWORK_ASSIGNED,
          title: 'Yeni ev tapşırığı',
          message: `"${hw.title}" tapşırığı verildi${dueLabel ? `. Son tarix: ${dueLabel}` : ''}`,
          metadata: { homeworkId: id, homeworkTitle: hw.title },
          actionUrl: `/student/homework/${id}`,
        });
      }
    }

    return { data: saved };
  }

  // GET /homework/:id/submissions
  async getSubmissions(
    homeworkId: string,
  ): Promise<{ data: HomeworkSubmission[] }> {
    return {
      data: await this.subRepo.find({
        where: { homeworkId },
        order: { submittedAt: 'DESC' },
      }),
    };
  }

  // PUT /homework/:id/submissions/:subId/grade
  async gradeSubmission(
    homeworkId: string,
    subId: string,
    dto: GradeSubmissionDto,
  ): Promise<{ data: HomeworkSubmission }> {
    const sub = await this.subRepo.findOne({
      where: { id: subId, homeworkId },
    });
    if (!sub) throw new NotFoundException('Təqdim yoxdur');
    sub.score = dto.score;
    sub.feedback = dto.feedback;
    sub.status = dto.status;
    sub.gradedAt = new Date();
    await this.subRepo.save(sub);

    // Update gradedCount on specific assignment
    if (sub.assignmentId) {
      const gradedCount = await this.subRepo
        .createQueryBuilder('s')
        .where('s.assignment_id = :aid AND s.graded_at IS NOT NULL', {
          aid: sub.assignmentId,
        })
        .getCount();
      await this.assignmentRepo.update(sub.assignmentId, {
        gradedCount,
      } as Partial<HomeworkAssignment>);
    }

    // Notify student
    const student = await this.studentRepo.findOne({
      where: { id: sub.studentId },
    });
    if (student?.userId) {
      void this.notificationService.create({
        userId: student.userId,
        type: NotificationType.HOMEWORK_GRADED,
        title: 'Tapşırıq qiymətləndirildi',
        message: `"${sub.homeworkTitle}": ${dto.score} bal`,
        metadata: {
          homeworkId,
          homeworkTitle: sub.homeworkTitle,
          score: dto.score,
        },
        actionUrl: `/student/homework/${homeworkId}`,
      });
    }

    return { data: sub };
  }

  // Find the applicable HomeworkAssignment for a student
  private async findStudentAssignment(
    homeworkId: string,
    student: Student,
  ): Promise<HomeworkAssignment | null> {
    const qb = this.assignmentRepo
      .createQueryBuilder('a')
      .where('a.homework_id = :hwId', { hwId: homeworkId });
    if (student.classId) {
      qb.andWhere(
        '(:classId = ANY(a.class_ids) OR :studentId = ANY(a.student_ids))',
        { classId: student.classId, studentId: student.id },
      );
    } else {
      qb.andWhere(':studentId = ANY(a.student_ids)', {
        studentId: student.id,
      });
    }
    return qb.getOne();
  }

  // GET /student/homework
  async getStudentHomework(user: User): Promise<{ data: unknown[] }> {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student) return { data: [] };

    const assignmentQb = this.assignmentRepo.createQueryBuilder('a');
    if (student.classId) {
      assignmentQb.where(
        '(:classId = ANY(a.class_ids) OR :studentId = ANY(a.student_ids))',
        { classId: student.classId, studentId: student.id },
      );
    } else {
      assignmentQb.where(':studentId = ANY(a.student_ids)', {
        studentId: student.id,
      });
    }
    assignmentQb.andWhere('a.status != :archived', { archived: 'ARCHIVED' });
    const assignments = await assignmentQb.getMany();

    const hwIds = [...new Set(assignments.map((a) => a.homeworkId))];
    if (hwIds.length === 0) return { data: [] };

    const homeworks = await this.hwRepo.find({
      where: { id: In(hwIds) },
    });

    homeworks.sort((a, b) => {
      const aDate =
        assignments.find((x) => x.homeworkId === a.id)?.dueDate?.getTime() ?? 0;
      const bDate =
        assignments.find((x) => x.homeworkId === b.id)?.dueDate?.getTime() ?? 0;
      return aDate - bDate;
    });

    const result = await Promise.all(
      homeworks.map(async (hw) => {
        const assignment = assignments.find((a) => a.homeworkId === hw.id);
        const submission = await this.subRepo.findOne({
          where: { homeworkId: hw.id, studentId: student.id },
        });
        return {
          ...hw,
          assignment: assignment ?? null,
          dueDate: assignment?.dueDate ?? null,
          assignedDate: assignment?.assignedDate ?? null,
          submission: submission ?? null,
          myStatus: submission?.status ?? 'NOT_SUBMITTED',
        };
      }),
    );

    return { data: result };
  }

  // GET /student/homework/:id
  async getStudentHomeworkById(
    id: string,
    user: User,
  ): Promise<{ data: unknown }> {
    const hw = await this.hwRepo.findOneOrFail({ where: { id } });
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });

    let assignment: HomeworkAssignment | null = null;
    let submission = null;

    if (student) {
      assignment = await this.findStudentAssignment(id, student);
      submission = await this.subRepo.findOne({
        where: { homeworkId: id, studentId: student.id },
      });
    }

    return {
      data: {
        ...hw,
        assignment: assignment ?? null,
        dueDate: assignment?.dueDate ?? null,
        assignedDate: assignment?.assignedDate ?? null,
        submission: submission ?? null,
        myStatus: submission?.status ?? 'NOT_SUBMITTED',
      },
    };
  }

  // POST /student/homework/:id/submit
  async submitHomework(
    id: string,
    dto: SubmitHomeworkDto,
    user: User,
  ): Promise<{ data: HomeworkSubmission }> {
    const hw = await this.hwRepo.findOneOrFail({ where: { id } });
    const student = await this.studentRepo.findOneOrFail({
      where: { userId: user.id },
    });

    const assignment = await this.findStudentAssignment(id, student);
    const dueDate = assignment?.dueDate ?? null;
    const now = new Date();
    const isLate = dueDate ? now > dueDate : false;
    const lateDays =
      isLate && dueDate
        ? Math.floor(
            (now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24),
          )
        : 0;

    const existing = await this.subRepo.findOne({
      where: { homeworkId: id, studentId: student.id },
    });

    if (existing) {
      if (
        existing.status === 'CHECKED' ||
        existing.status === 'COMPLETED'
      ) {
        throw new BadRequestException(
          'Tapşırıq artıq qiymətləndirilmişdir. Yenidən göndərmək mümkün deyil.',
        );
      }
      const newVersion: HomeworkSubmission['versions'][0] = {
        version: existing.version + 1,
        textContent: dto.textContent ?? null,
        files: (dto.files ?? []) as HomeworkSubmission['files'],
        submittedAt: now.toISOString(),
      };
      existing.versions = [...existing.versions, newVersion];
      existing.version = existing.version + 1;
      existing.textContent = dto.textContent ?? null;
      existing.files = (dto.files ?? []) as HomeworkSubmission['files'];
      existing.submittedAt = now;
      existing.isLate = isLate;
      existing.lateDays = lateDays;
      existing.status = isLate ? 'LATE' : 'SUBMITTED';
      return { data: await this.subRepo.save(existing) };
    }

    const sub = this.subRepo.create({
      homeworkId: id,
      assignmentId: assignment?.id ?? null,
      homeworkTitle: hw.title,
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      studentNumber: student.studentNumber,
      textContent: dto.textContent ?? null,
      files: (dto.files ?? []) as HomeworkSubmission['files'],
      version: 1,
      versions: [
        {
          version: 1,
          textContent: dto.textContent ?? null,
          files: (dto.files ?? []) as HomeworkSubmission['files'],
          submittedAt: now.toISOString(),
        },
      ],
      status: isLate ? 'LATE' : 'SUBMITTED',
      isLate,
      lateDays,
      maxScore: hw.maxScore,
      submittedAt: now,
    } as Partial<HomeworkSubmission>);

    await this.subRepo.save(sub);

    // Update assignment submittedCount
    if (assignment) {
      const submittedCount = await this.subRepo.count({
        where: { assignmentId: assignment.id },
      });
      await this.assignmentRepo.update(assignment.id, {
        submittedCount,
      } as Partial<HomeworkAssignment>);
    }

    return { data: sub };
  }

  // POST /homework/:id/remind
  async sendReminder(
    id: string,
    user: User,
  ): Promise<{ data: { sent: number }; message: string }> {
    const hw = await this.hwRepo.findOne({ where: { id } });
    if (!hw) throw new NotFoundException('Tapşırıq tapılmadı');

    // Gather all assigned studentIds
    const assignments = await this.assignmentRepo.find({ where: { homeworkId: id } });
    if (assignments.length === 0) {
      return { data: { sent: 0 }, message: 'Heç bir tələbə tapşırılmayıb' };
    }

    const allStudentIds = new Set<string>();

    // Direct studentIds from assignments
    for (const a of assignments) {
      for (const sid of a.studentIds ?? []) allStudentIds.add(sid);
    }

    // Students from classIds
    const allClassIds = [
      ...new Set(assignments.flatMap((a) => a.classIds ?? [])),
    ];
    if (allClassIds.length > 0) {
      const classStudents = await this.studentRepo.find({
        where: { classId: In(allClassIds) },
      });
      for (const s of classStudents) allStudentIds.add(s.id);
    }

    if (allStudentIds.size === 0) {
      return { data: { sent: 0 }, message: 'Heç bir tələbə tapılmadı' };
    }

    // Find already-submitted students
    const submissions = await this.subRepo.find({ where: { homeworkId: id } });
    const submittedIds = new Set(
      submissions
        .filter((s) => s.status !== 'NOT_SUBMITTED')
        .map((s) => s.studentId),
    );

    // Target: assigned but NOT yet submitted
    const targetIds = [...allStudentIds].filter((sid) => !submittedIds.has(sid));

    if (targetIds.length === 0) {
      return { data: { sent: 0 }, message: 'Bütün tələbələr tapşırığı artıq göndərib' };
    }

    const students = await this.studentRepo.find({
      where: { id: In(targetIds) },
    });

    const dueDate = assignments[0]?.dueDate;
    const dueLabel = dueDate
      ? new Date(dueDate).toLocaleDateString('az-AZ')
      : null;

    let sent = 0;
    for (const student of students) {
      if (!student.userId) continue;
      void this.notificationService.create({
        userId: student.userId,
        type: NotificationType.HOMEWORK_DEADLINE,
        title: 'Tapşırıq xatırlatması',
        message: `"${hw.title}" tapşırığını göndərməyi unutmayın${dueLabel ? `. Son tarix: ${dueLabel}` : ''}`,
        metadata: { homeworkId: id, homeworkTitle: hw.title },
        actionUrl: `/student/homework/${id}`,
      });
      sent++;
    }

    void user; // suppress unused warning — future: log sender
    return {
      data: { sent },
      message: `${sent} tələbəyə xatırlatma göndərildi`,
    };
  }

  // Used by class service and parent service
  async findByClassId(
    classId: string,
  ): Promise<(Homework & { dueDate: Date | null })[]> {
    const assignments = await this.assignmentRepo
      .createQueryBuilder('a')
      .where(':classId = ANY(a.class_ids)', { classId })
      .getMany();

    if (assignments.length === 0) return [];

    const hwIds = [...new Set(assignments.map((a) => a.homeworkId))];
    const homeworks = await this.hwRepo.find({ where: { id: In(hwIds) } });

    return homeworks.map((hw) => ({
      ...hw,
      dueDate: assignments.find((a) => a.homeworkId === hw.id)?.dueDate ?? null,
    }));
  }
}
