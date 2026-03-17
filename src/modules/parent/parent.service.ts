import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { In, Repository } from 'typeorm';
import { Student } from '../student/entities/student.entity';
import { User } from '../../users/user.entity';
import { Parent } from './entities/parent.entity';
import { CreateParentDto } from './dto/create-parent.dto';
import { UpdateParentDto } from './dto/update-parent.dto';
import { ParentFilterDto } from './dto/parent-filter.dto';
import { Role } from '../../shared/types/enums';
import { PaginationMeta } from '../../shared/types/pagination';

type EnrichedParent = Parent & { childrenNames: string[] };

@Injectable()
export class ParentService {
  constructor(
    @InjectRepository(Parent) private parentRepo: Repository<Parent>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    @InjectRepository(User) private userRepo: Repository<User>,
  ) {}

  async findAll(
    user: User,
    filter: ParentFilterDto,
  ): Promise<{ data: EnrichedParent[]; meta: PaginationMeta }> {
    const qb = this.parentRepo.createQueryBuilder('p');

    switch (user.role) {
      case Role.SUPER_ADMIN:
        break;
      case Role.COURSE:
        qb.andWhere('p.organization_id = :orgId', {
          orgId: user.organizationId,
        });
        break;
      case Role.TEACHER:
        qb.andWhere('p.teacher_id = :teacherId', { teacherId: user.id });
        break;
      case Role.PARENT:
        qb.andWhere('p.user_id = :userId', { userId: user.id });
        break;
      default:
        return {
          data: [],
          meta: {
            total: 0,
            page: 1,
            perPage: 20,
            totalPages: 0,
            hasNext: false,
            hasPrev: false,
          },
        };
    }

    if (filter.search) {
      qb.andWhere(
        '(p.first_name ILIKE :search OR p.last_name ILIKE :search OR p.email ILIKE :search OR p.phone ILIKE :search)',
        { search: `%${filter.search}%` },
      );
    }

    const sortOrder =
      filter.sortOrder?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    qb.orderBy('p.first_name', sortOrder);

    const page = filter.page ?? 1;
    const perPage = filter.limit ?? filter.perPage ?? 20;
    const total = await qb.getCount();
    const totalPages = Math.ceil(total / perPage);

    qb.skip((page - 1) * perPage).take(perPage);
    const data = await qb.getMany();

    const enriched: EnrichedParent[] = await Promise.all(
      data.map(async (parent) => {
        let childrenNames: string[] = [];
        if (parent.childrenIds.length > 0) {
          const children = await this.studentRepo.find({
            where: { id: In(parent.childrenIds) },
            select: ['id', 'firstName', 'lastName'],
          });
          childrenNames = children.map((c) => `${c.firstName} ${c.lastName}`);
        }
        return { ...parent, childrenNames };
      }),
    );

    return {
      data: enriched,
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

  async findOne(id: string, user: User): Promise<{ data: Parent }> {
    const p = await this.parentRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Valideyn tapılmadı');
    this.checkAccess(p, user);
    return { data: p };
  }

  async create(
    dto: CreateParentDto,
    currentUser: User,
  ): Promise<{ data: Parent; message: string }> {
    const existing = await this.userRepo.findOne({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException('Bu email artıq istifadə olunur');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const newUser = this.userRepo.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
      role: Role.PARENT,
      isActive: true,
      isIndependent: false,
      organizationId: currentUser.organizationId,
    });
    const savedUser = await this.userRepo.save(newUser);

    const parent = this.parentRepo.create({
      userId: savedUser.id,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone ?? null,
      childrenIds: dto.childrenIds ?? [],
      teacherId: currentUser.role === Role.TEACHER ? currentUser.id : null,
      organizationId: currentUser.organizationId ?? null,
      isActive: true,
    });
    const saved = await this.parentRepo.save(parent);

    // Bind students: update each student's parentId
    if (dto.childrenIds?.length) {
      await this.studentRepo.update(
        { id: In(dto.childrenIds) },
        { parentId: savedUser.id },
      );
    }

    return { data: saved, message: 'Valideyn yaradıldı' };
  }

  async update(
    id: string,
    dto: UpdateParentDto,
    user: User,
  ): Promise<{ data: Parent; message: string }> {
    const p = await this.parentRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Valideyn tapılmadı');
    this.checkAccess(p, user);

    // Handle children re-linking
    if (dto.childrenIds !== undefined) {
      const oldIds = p.childrenIds;
      const newIds = dto.childrenIds;
      const removed = oldIds.filter((id) => !newIds.includes(id));
      const added = newIds.filter((id) => !oldIds.includes(id));
      if (removed.length > 0) {
        await this.studentRepo.update({ id: In(removed) }, { parentId: null });
      }
      if (added.length > 0) {
        await this.studentRepo.update({ id: In(added) }, { parentId: p.userId });
      }
    }

    Object.assign(p, dto);
    const saved = await this.parentRepo.save(p);
    return { data: saved, message: 'Valideyn yeniləndi' };
  }

  async remove(
    id: string,
    user: User,
  ): Promise<{ data: { deleted: boolean }; message: string }> {
    const p = await this.parentRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Valideyn tapılmadı');
    this.checkAccess(p, user);
    await this.parentRepo.remove(p);
    return { data: { deleted: true }, message: 'Valideyn silindi' };
  }

  async linkChild(
    parentId: string,
    studentId: string,
    currentUser: User,
  ): Promise<{ data: Parent; message: string }> {
    const parent = await this.parentRepo.findOne({ where: { id: parentId } });
    if (!parent) throw new NotFoundException('Valideyn tapılmadı');
    this.checkAccess(parent, currentUser);

    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });
    if (!student) throw new NotFoundException('Tələbə tapılmadı');

    if (!parent.childrenIds.includes(studentId)) {
      parent.childrenIds = [...parent.childrenIds, studentId];
      await this.parentRepo.save(parent);
    }

    await this.studentRepo.update(studentId, { parentId: parent.userId });
    return { data: parent, message: 'Uşaq əlavə edildi' };
  }

  async unlinkChild(
    parentId: string,
    studentId: string,
    currentUser: User,
  ): Promise<{ data: Parent; message: string }> {
    const parent = await this.parentRepo.findOne({ where: { id: parentId } });
    if (!parent) throw new NotFoundException('Valideyn tapılmadı');
    this.checkAccess(parent, currentUser);

    parent.childrenIds = parent.childrenIds.filter((id) => id !== studentId);
    await this.parentRepo.save(parent);
    await this.studentRepo.update(studentId, { parentId: null });
    return { data: parent, message: 'Uşaq çıxarıldı' };
  }

  private checkAccess(p: Parent, user: User): void {
    if (user.role === Role.SUPER_ADMIN) return;
    if (user.role === Role.COURSE && p.organizationId !== user.organizationId) {
      throw new ForbiddenException('Bu valideyinə icazəniz yoxdur');
    }
    if (user.role === Role.TEACHER && p.teacherId !== user.id) {
      throw new ForbiddenException('Bu valideyinə icazəniz yoxdur');
    }
    if (user.role === Role.PARENT && p.userId !== user.id) {
      throw new ForbiddenException('Bu valideyinə icazəniz yoxdur');
    }
  }
}
