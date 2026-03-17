import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Question } from './entities/question.entity';
import { User } from '../../users/user.entity';
import { Role, Difficulty } from '../../shared/types/enums';
import {
  BulkActionDto,
  BulkDuplicateDto,
  CreateQuestionDto,
  QuestionFilterDto,
  RandomQuestionsDto,
  UpdateQuestionDto,
} from './dto/question.dto';
import { PaginationMeta } from '../../shared/types/pagination';

@Injectable()
export class QuestionService {
  constructor(
    @InjectRepository(Question) private questionRepo: Repository<Question>,
  ) {}

  async findAll(
    user: User,
    filter: QuestionFilterDto,
  ): Promise<{ data: Question[]; meta?: PaginationMeta }> {
    const qb = this.questionRepo.createQueryBuilder('q');

    if (user.role === Role.TEACHER) {
      qb.andWhere('q.teacher_id = :teacherId', { teacherId: user.id });
    } else if (user.role === Role.COURSE) {
      qb.andWhere('q.organization_id = :orgId', { orgId: user.organizationId });
    }

    if (filter.bankId)
      qb.andWhere('q.question_bank_id = :bankId', { bankId: filter.bankId });
    if (filter.standalone === true) qb.andWhere('q.question_bank_id IS NULL');
    if (filter.favorites === true) qb.andWhere('q.is_favorite = true');
    if (filter.type) qb.andWhere('q.type = :type', { type: filter.type });
    if (filter.difficulty)
      qb.andWhere('q.difficulty = :difficulty', {
        difficulty: filter.difficulty,
      });
    if (filter.topic)
      qb.andWhere('q.topic ILIKE :topic', { topic: `%${filter.topic}%` });
    if (filter.status === 'active') qb.andWhere('q.is_active = true');
    if (filter.status === 'inactive') qb.andWhere('q.is_active = false');
    if (filter.search) {
      qb.andWhere('(q.text ILIKE :search OR q.topic ILIKE :search)', {
        search: `%${filter.search}%`,
      });
    }

    qb.orderBy('q.created_at', 'DESC');

    const page = filter.page ?? 1;
    const perPage = filter.limit ?? filter.perPage ?? 100;
    const total = await qb.getCount();
    const totalPages = Math.ceil(total / perPage);
    qb.skip((page - 1) * perPage).take(perPage);
    const data = await qb.getMany();

    return {
      data,
      meta: {
        total,
        page,
        perPage,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(id: string, user: User): Promise<{ data: Question }> {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Sual tapılmadı');
    this.checkAccess(q, user);
    return { data: q };
  }

  async create(
    dto: CreateQuestionDto,
    user: User,
  ): Promise<{ data: Question; message: string }> {
    const question = this.questionRepo.create({
      questionBankId: dto.questionBankId ?? null,
      teacherId: user.id,
      organizationId: user.organizationId ?? null,
      type: dto.type,
      difficulty: dto.difficulty,
      text: dto.text,
      points: dto.points ?? 10,
      options: dto.options ?? [],
      correctAnswer: dto.correctAnswer ?? {},
      explanation: dto.explanation ?? null,
      hint: dto.hint ?? null,
      tags: dto.tags ?? [],
      subject: dto.subject ?? null,
      topic: dto.topic ?? null,
      source: dto.source ?? null,
      isFavorite: false,
      isActive: true,
      usageCount: 0,
      correctRate: null,
    });
    const saved = await this.questionRepo.save(question);
    return { data: saved, message: 'Sual yaradıldı' };
  }

  async update(
    id: string,
    dto: UpdateQuestionDto,
    user: User,
  ): Promise<{ data: Question; message: string }> {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Sual tapılmadı');
    this.checkAccess(q, user);
    Object.assign(q, dto);
    const saved = await this.questionRepo.save(q);
    return { data: saved, message: 'Sual yeniləndi' };
  }

  async remove(
    id: string,
    user: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Sual tapılmadı');
    this.checkAccess(q, user);
    await this.questionRepo.remove(q);
    return { data: { deleted: true }, message: 'Sual silindi' };
  }

  async toggleFavorite(id: string, user: User): Promise<{ data: Question }> {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Sual tapılmadı');
    this.checkAccess(q, user);
    q.isFavorite = !q.isFavorite;
    const saved = await this.questionRepo.save(q);
    return { data: saved };
  }

  async toggleActive(id: string, user: User): Promise<{ data: Question }> {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Sual tapılmadı');
    this.checkAccess(q, user);
    q.isActive = !q.isActive;
    const saved = await this.questionRepo.save(q);
    return { data: saved };
  }

  async bulkAction(
    dto: BulkActionDto,
    user: User,
  ): Promise<{ data: { affected: number } }> {
    const questions = await this.questionRepo.find({
      where: { id: In(dto.ids), teacherId: user.id },
    });

    let affected = 0;

    switch (dto.action) {
      case 'delete':
        await this.questionRepo.remove(questions);
        affected = questions.length;
        break;
      case 'move':
        await this.questionRepo.update(
          { id: In(dto.ids) },
          { questionBankId: dto.targetBankId ?? null },
        );
        affected = dto.ids.length;
        break;
      case 'tag':
        for (const q of questions) {
          q.tags = [...new Set([...q.tags, ...(dto.tags ?? [])])];
        }
        await this.questionRepo.save(questions);
        affected = questions.length;
        break;
      case 'difficulty':
        if (dto.difficulty) {
          await this.questionRepo.update(
            { id: In(dto.ids) },
            { difficulty: dto.difficulty as Difficulty },
          );
          affected = dto.ids.length;
        }
        break;
      case 'favorite':
        for (const q of questions) {
          q.isFavorite = !q.isFavorite;
        }
        await this.questionRepo.save(questions);
        affected = questions.length;
        break;
      case 'activate':
        await this.questionRepo.update({ id: In(dto.ids) }, { isActive: true });
        affected = dto.ids.length;
        break;
      case 'deactivate':
        await this.questionRepo.update(
          { id: In(dto.ids) },
          { isActive: false },
        );
        affected = dto.ids.length;
        break;
    }

    return { data: { affected } };
  }

  async bulkDuplicate(
    dto: BulkDuplicateDto,
    user: User,
  ): Promise<{ data: Question[]; message: string }> {
    const questions = await this.questionRepo.find({
      where: { id: In(dto.ids), teacherId: user.id },
    });

    const copies = questions.map((q) =>
      this.questionRepo.create({
        questionBankId: dto.targetBankId ?? q.questionBankId,
        teacherId: user.id,
        organizationId: user.organizationId ?? null,
        type: q.type,
        difficulty: q.difficulty,
        text: q.text,
        points: q.points,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        hint: q.hint,
        tags: [...q.tags],
        subject: q.subject,
        topic: q.topic,
        source: q.source,
        isFavorite: false,
        isActive: q.isActive,
        usageCount: 0,
        correctRate: null,
      }),
    );

    const saved = await this.questionRepo.save(copies);
    return { data: saved, message: `${saved.length} sual kopyalandı` };
  }

  async randomQuestions(
    dto: RandomQuestionsDto,
    user: User,
  ): Promise<{ data: Question[] }> {
    const qb = this.questionRepo
      .createQueryBuilder('q')
      .where('q.teacher_id = :teacherId', { teacherId: user.id })
      .andWhere('q.is_active = true');

    if (dto.sources && dto.sources.length > 0) {
      const bankIds = dto.sources
        .map((s) => s.bankId)
        .filter(Boolean) as string[];
      const hasStandalone = dto.sources.some((s) => !s.bankId);
      if (bankIds.length > 0 && hasStandalone) {
        qb.andWhere(
          '(q.question_bank_id IN (:...bankIds) OR q.question_bank_id IS NULL)',
          { bankIds },
        );
      } else if (bankIds.length > 0) {
        qb.andWhere('q.question_bank_id IN (:...bankIds)', { bankIds });
      } else if (hasStandalone) {
        qb.andWhere('q.question_bank_id IS NULL');
      }
    }

    if (dto.filters?.type)
      qb.andWhere('q.type = :type', { type: dto.filters.type });
    if (dto.filters?.difficulty)
      qb.andWhere('q.difficulty = :difficulty', {
        difficulty: dto.filters.difficulty,
      });

    qb.orderBy('RANDOM()').limit(dto.count);
    const data = await qb.getMany();
    return { data };
  }

  async getAnalytics(
    id: string,
    user: User,
  ): Promise<{ data: Record<string, unknown> }> {
    const q = await this.questionRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Sual tapılmadı');
    this.checkAccess(q, user);

    return {
      data: {
        questionId: id,
        usedInExamCount: q.usageCount,
        totalAttempts: 0,
        correctRate: q.correctRate,
        avgTimeSeconds: null,
        discriminationIndex: null,
        answerDistribution: null,
        examHistory: [],
      },
    };
  }

  private checkAccess(q: Question, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (q.teacherId !== user.id) {
      if (user.role === Role.COURSE && q.organizationId === user.organizationId)
        return;
      throw new ForbiddenException('Bu suala icazəniz yoxdur');
    }
  }
}
