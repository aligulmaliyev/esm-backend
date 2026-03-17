import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subject } from './entities/subject.entity';
import { CreateSubjectDto, UpdateSubjectDto } from './dto/subject.dto';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

@Injectable()
export class SubjectService {
  constructor(
    @InjectRepository(Subject) private subjectRepo: Repository<Subject>,
  ) {}

  async findAll(user: User): Promise<{ data: Subject[] }> {
    const qb = this.subjectRepo
      .createQueryBuilder('s')
      .where('s.is_active = true');

    if (user.role === Role.COURSE) {
      qb.andWhere('s.organization_id = :orgId', { orgId: user.organizationId });
    } else if (user.role === Role.TEACHER && user.isIndependent) {
      qb.andWhere('s.teacher_id = :teacherId', { teacherId: user.id });
    } else if (user.role === Role.TEACHER) {
      // Linked teacher — sees org subjects
      qb.andWhere('s.organization_id = :orgId', { orgId: user.organizationId });
    }

    const subjects = await qb.orderBy('s.name', 'ASC').getMany();
    return { data: subjects };
  }

  async create(
    dto: CreateSubjectDto,
    user: User,
  ): Promise<{ data: Subject }> {
    const subject = await this.subjectRepo.save({
      name: dto.name,
      description: dto.description ?? null,
      organizationId: user.isIndependent ? null : (user.organizationId ?? null),
      teacherId: user.isIndependent ? user.id : null,
      isActive: true,
    });
    return { data: subject };
  }

  async update(
    id: string,
    dto: UpdateSubjectDto,
    user: User,
  ): Promise<{ data: Subject }> {
    const subject = await this.subjectRepo.findOne({ where: { id } });
    if (!subject) throw new NotFoundException('Fənn tapılmadı');
    this.checkOwnership(subject, user);

    if (dto.name !== undefined) subject.name = dto.name;
    if (dto.description !== undefined) subject.description = dto.description ?? null;

    const saved = await this.subjectRepo.save(subject);
    return { data: saved };
  }

  async remove(id: string, user: User): Promise<{ data: { id: string } }> {
    const subject = await this.subjectRepo.findOne({ where: { id } });
    if (!subject) throw new NotFoundException('Fənn tapılmadı');
    this.checkOwnership(subject, user);

    await this.subjectRepo.remove(subject);
    return { data: { id } };
  }

  private checkOwnership(subject: Subject, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (user.role === Role.COURSE) {
      if (subject.organizationId !== user.organizationId)
        throw new ForbiddenException('Bu fənnə icazəniz yoxdur');
    } else if (user.isIndependent) {
      if (subject.teacherId !== user.id)
        throw new ForbiddenException('Bu fənnə icazəniz yoxdur');
    }
  }
}
