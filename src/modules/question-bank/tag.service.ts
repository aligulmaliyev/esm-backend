import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Question } from './entities/question.entity';
import { User } from '../../users/user.entity';

export interface TagCount {
  name: string;
  count: number;
}

@Injectable()
export class TagService {
  constructor(
    @InjectRepository(Question) private questionRepo: Repository<Question>,
  ) {}

  async findAll(user: User): Promise<{ data: TagCount[] }> {
    const qb = this.questionRepo
      .createQueryBuilder('q')
      .select('unnest(q.tags)', 'name')
      .addSelect('COUNT(*)', 'count')
      .where('q.teacher_id = :teacherId', { teacherId: user.id })
      .groupBy('name')
      .orderBy('count', 'DESC');

    const raw = await qb.getRawMany<{ name: string; count: string }>();
    return {
      data: raw.map((r) => ({ name: r.name, count: parseInt(r.count, 10) })),
    };
  }

  async rename(
    oldName: string,
    newName: string,
    user: User,
  ): Promise<{ data: { renamed: string; to: string } }> {
    await this.questionRepo
      .createQueryBuilder()
      .update()
      .set({
        tags: () =>
          `array_replace(tags, '${oldName.replace(/'/g, "''")}', '${newName.replace(/'/g, "''")}')`,
      })
      .where('teacher_id = :teacherId AND :tag = ANY(tags)', {
        teacherId: user.id,
        tag: oldName,
      })
      .execute();

    return { data: { renamed: oldName, to: newName } };
  }

  async merge(
    source: string,
    target: string,
    user: User,
  ): Promise<{ data: { merged: string; into: string } }> {
    const questions = await this.questionRepo.find({
      where: { teacherId: user.id },
    });
    const updated = questions.filter((q) => q.tags.includes(source));

    for (const q of updated) {
      q.tags = [...new Set([...q.tags.filter((t) => t !== source), target])];
    }
    if (updated.length > 0) {
      await this.questionRepo.save(updated);
    }

    return { data: { merged: source, into: target } };
  }

  async remove(
    name: string,
    user: User,
  ): Promise<{ data: null; message: string }> {
    await this.questionRepo
      .createQueryBuilder()
      .update()
      .set({ tags: () => `array_remove(tags, '${name.replace(/'/g, "''")}')` })
      .where('teacher_id = :teacherId AND :tag = ANY(tags)', {
        teacherId: user.id,
        tag: name,
      })
      .execute();

    return { data: null, message: 'Etiket silindi' };
  }
}
