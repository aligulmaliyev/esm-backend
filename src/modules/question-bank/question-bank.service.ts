import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuestionBank } from './entities/question-bank.entity';
import { Question } from './entities/question.entity';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';
import {
  CreateQuestionBankDto,
  ImportBankDto,
  QuestionBankFilterDto,
  UpdateQuestionBankDto,
} from './dto/question-bank.dto';

@Injectable()
export class QuestionBankService {
  constructor(
    @InjectRepository(QuestionBank) private bankRepo: Repository<QuestionBank>,
    @InjectRepository(Question) private questionRepo: Repository<Question>,
  ) {}

  async findAllBanks(
    user: User,
    filter: QuestionBankFilterDto,
  ): Promise<{ data: (QuestionBank & { questionCount: number })[] }> {
    const qb = this.bankRepo.createQueryBuilder('b');

    if (user.role === Role.TEACHER) {
      qb.andWhere('(b.teacher_id = :teacherId OR b.is_shared = true)', {
        teacherId: user.id,
      });
    } else if (user.role === Role.COURSE) {
      qb.andWhere('b.organization_id = :orgId', { orgId: user.organizationId });
    }

    if (filter.search) {
      qb.andWhere('(b.name ILIKE :search OR b.subject ILIKE :search)', {
        search: `%${filter.search}%`,
      });
    }
    if (filter.subject) {
      qb.andWhere('b.subject ILIKE :subject', {
        subject: `%${filter.subject}%`,
      });
    }

    qb.orderBy('b.name', 'ASC');
    const data = await qb.getMany();

    const enriched = await Promise.all(
      data.map(async (bank) => {
        const questionCount = await this.questionRepo.count({
          where: { questionBankId: bank.id },
        });
        return { ...bank, questionCount };
      }),
    );

    return { data: enriched };
  }

  async createBank(
    dto: CreateQuestionBankDto,
    user: User,
  ): Promise<{ data: QuestionBank; message: string }> {
    const bank = this.bankRepo.create({
      name: dto.name,
      subject: dto.subject ?? null,
      description: dto.description ?? null,
      color: dto.color ?? '#3B82F6',
      icon: dto.icon ?? null,
      tags: dto.tags ?? [],
      isShared: dto.isShared ?? false,
      teacherId: user.id,
      organizationId: user.organizationId ?? null,
    });
    const saved = await this.bankRepo.save(bank);
    return { data: saved, message: 'Sual bankı yaradıldı' };
  }

  async updateBank(
    id: string,
    dto: UpdateQuestionBankDto,
    user: User,
  ): Promise<{ data: QuestionBank; message: string }> {
    const bank = await this.bankRepo.findOne({ where: { id } });
    if (!bank) throw new NotFoundException('Sual bankı tapılmadı');
    this.checkBankAccess(bank, user);
    Object.assign(bank, dto);
    const saved = await this.bankRepo.save(bank);
    return { data: saved, message: 'Sual bankı yeniləndi' };
  }

  async removeBank(
    id: string,
    user: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const bank = await this.bankRepo.findOne({ where: { id } });
    if (!bank) throw new NotFoundException('Sual bankı tapılmadı');
    this.checkBankAccess(bank, user);
    await this.questionRepo.delete({ questionBankId: id });
    await this.bankRepo.remove(bank);
    return { data: { deleted: true }, message: 'Sual bankı silindi' };
  }

  async toggleShare(id: string, user: User): Promise<{ data: QuestionBank }> {
    const bank = await this.bankRepo.findOne({ where: { id } });
    if (!bank) throw new NotFoundException('Sual bankı tapılmadı');
    this.checkBankAccess(bank, user);
    bank.isShared = !bank.isShared;
    const saved = await this.bankRepo.save(bank);
    return { data: saved };
  }

  async duplicateBank(
    id: string,
    user: User,
  ): Promise<{ data: QuestionBank; message: string }> {
    const bank = await this.bankRepo.findOne({ where: { id } });
    if (!bank) throw new NotFoundException('Sual bankı tapılmadı');

    const newBank = this.bankRepo.create({
      name: `${bank.name} (kopiya)`,
      subject: bank.subject,
      description: bank.description,
      color: bank.color,
      icon: bank.icon,
      tags: [...bank.tags],
      isShared: false,
      teacherId: user.id,
      organizationId: user.organizationId ?? null,
    });
    const savedBank = await this.bankRepo.save(newBank);

    const questions = await this.questionRepo.find({
      where: { questionBankId: id },
    });
    if (questions.length > 0) {
      const copies = questions.map((q) => {
        const copy = this.questionRepo.create({
          questionBankId: savedBank.id,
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
        });
        return copy;
      });
      await this.questionRepo.save(copies);
    }

    return { data: savedBank, message: 'Bank kopyalandı' };
  }

  async exportBank(
    id: string,
    _user: User,
  ): Promise<{
    data: { bank: QuestionBank; questions: Question[]; exportedAt: string };
  }> {
    const bank = await this.bankRepo.findOne({ where: { id } });
    if (!bank) throw new NotFoundException('Sual bankı tapılmadı');
    const questions = await this.questionRepo.find({
      where: { questionBankId: id },
    });
    return { data: { bank, questions, exportedAt: new Date().toISOString() } };
  }

  async importBank(
    dto: ImportBankDto,
    user: User,
  ): Promise<{ data: QuestionBank; message: string }> {
    const newBank = this.bankRepo.create({
      name: dto.bank.name,
      subject: dto.bank.subject ?? null,
      description: dto.bank.description ?? null,
      color: dto.bank.color ?? '#3B82F6',
      tags: dto.bank.tags ?? [],
      isShared: false,
      teacherId: user.id,
      organizationId: user.organizationId ?? null,
    });
    const savedBank = await this.bankRepo.save(newBank);

    if (dto.questions && dto.questions.length > 0) {
      const questions = dto.questions.map((q) =>
        this.questionRepo.create({
          ...(q as Partial<Question>),
          id: undefined,
          questionBankId: savedBank.id,
          teacherId: user.id,
          organizationId: user.organizationId ?? null,
          usageCount: 0,
          correctRate: null,
        }),
      );
      await this.questionRepo.save(questions);
    }

    return { data: savedBank, message: 'Bank import edildi' };
  }

  private checkBankAccess(bank: QuestionBank, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (bank.teacherId !== user.id && user.role !== Role.COURSE) {
      throw new ForbiddenException('Bu banka icazəniz yoxdur');
    }
  }
}
