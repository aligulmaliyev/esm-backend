import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SyllabusSection } from './entities/syllabus-section.entity';
import { Exam } from '../exam/entities/exam.entity';
import {
  CreateSectionDto,
  UpdateSectionDto,
  ReorderSectionsDto,
} from './dto/create-section.dto';
import { User } from '../../users/user.entity';

@Injectable()
export class SyllabusService {
  constructor(
    @InjectRepository(SyllabusSection)
    private sectionRepo: Repository<SyllabusSection>,

    @InjectRepository(Exam)
    private examRepo: Repository<Exam>,
  ) {}

  async getSections(
    classId: string,
    _user: User,
  ): Promise<{ data: SyllabusSection[] }> {
    const sections = await this.sectionRepo.find({
      where: { classId },
      order: { order: 'ASC' },
    });
    return { data: sections };
  }

  async createSection(
    classId: string,
    dto: CreateSectionDto,
    _user: User,
  ): Promise<{ data: SyllabusSection; message: string }> {
    // Auto-set order = max + 1
    const maxResult = await this.sectionRepo
      .createQueryBuilder('section')
      .select('MAX(section.order)', 'maxOrder')
      .where('section.class_id = :classId', { classId })
      .getRawOne<{ maxOrder: number | null }>();

    const nextOrder = (maxResult?.maxOrder ?? -1) + 1;

    // Lookup linked exam title if examId provided
    let linkedExamTitle = dto.linkedExamTitle ?? null;
    if (dto.linkedExamId && !linkedExamTitle) {
      const exam = await this.examRepo.findOne({
        where: { id: dto.linkedExamId },
      });
      linkedExamTitle = exam?.title ?? null;
    }

    const section = this.sectionRepo.create({
      classId,
      order: nextOrder,
      title: dto.title,
      description: dto.description ?? null,
      topics: dto.topics ?? [],
      objectives: dto.objectives ?? null,
      status: dto.status ?? 'upcoming',
      linkedMaterialIds: dto.linkedMaterialIds ?? [],
      linkedMaterialTitles: dto.linkedMaterialTitles ?? [],
      linkedExamId: dto.linkedExamId ?? null,
      linkedExamTitle,
      linkedHomeworkId: dto.linkedHomeworkId ?? null,
      linkedHomeworkTitle: dto.linkedHomeworkTitle ?? null,
    });

    const saved = await this.sectionRepo.save(section);
    return { data: saved, message: 'Bölmə yaradıldı' };
  }

  async updateSection(
    sectionId: string,
    dto: UpdateSectionDto,
  ): Promise<{ data: SyllabusSection; message: string }> {
    const section = await this.sectionRepo.findOne({
      where: { id: sectionId },
    });
    if (!section) throw new NotFoundException('Bölmə tapılmadı');

    // Lookup linked exam title if examId changed
    if (dto.linkedExamId && !dto.linkedExamTitle) {
      const exam = await this.examRepo.findOne({
        where: { id: dto.linkedExamId },
      });
      dto.linkedExamTitle = exam?.title ?? undefined;
    }

    Object.assign(section, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.topics !== undefined && { topics: dto.topics }),
      ...(dto.objectives !== undefined && { objectives: dto.objectives }),
      ...(dto.status !== undefined && { status: dto.status }),
      ...(dto.linkedMaterialIds !== undefined && {
        linkedMaterialIds: dto.linkedMaterialIds,
      }),
      ...(dto.linkedMaterialTitles !== undefined && {
        linkedMaterialTitles: dto.linkedMaterialTitles,
      }),
      ...(dto.linkedExamId !== undefined && { linkedExamId: dto.linkedExamId }),
      ...(dto.linkedExamTitle !== undefined && {
        linkedExamTitle: dto.linkedExamTitle,
      }),
      ...(dto.linkedHomeworkId !== undefined && {
        linkedHomeworkId: dto.linkedHomeworkId,
      }),
      ...(dto.linkedHomeworkTitle !== undefined && {
        linkedHomeworkTitle: dto.linkedHomeworkTitle,
      }),
      ...(dto.order !== undefined && { order: dto.order }),
    });

    const saved = await this.sectionRepo.save(section);
    return { data: saved, message: 'Bölmə yeniləndi' };
  }

  async deleteSection(
    sectionId: string,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const section = await this.sectionRepo.findOne({
      where: { id: sectionId },
    });
    if (!section) throw new NotFoundException('Bölmə tapılmadı');
    await this.sectionRepo.remove(section);
    return { data: { deleted: true }, message: 'Bölmə silindi' };
  }

  async reorderSections(
    classId: string,
    dto: ReorderSectionsDto,
  ): Promise<{ data: SyllabusSection[]; message: string }> {
    const updates = dto.ids.map((id, index) =>
      this.sectionRepo.update({ id, classId }, { order: index }),
    );
    await Promise.all(updates);

    const sections = await this.sectionRepo.find({
      where: { classId },
      order: { order: 'ASC' },
    });
    return { data: sections, message: 'Sıralama yeniləndi' };
  }
}
