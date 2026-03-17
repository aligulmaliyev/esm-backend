import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MaterialCategoryEntity } from './entities/material-category.entity';
import { Material } from './entities/material.entity';
import { User } from '../../users/user.entity';
import { Student } from '../student/entities/student.entity';
import { Role } from '../../shared/types/enums';
import { IsOptional, IsString, IsNumber } from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';

export class CreateCategoryDto {
  @ApiProperty() @IsString() name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icon?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() sortOrder?: number;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() icon?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() sortOrder?: number;
}

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

@Injectable()
export class MaterialCategoryService {
  constructor(
    @InjectRepository(MaterialCategoryEntity)
    private categoryRepo: Repository<MaterialCategoryEntity>,
    @InjectRepository(Material)
    private materialRepo: Repository<Material>,
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
  ) {}

  async findAll(currentUser: User) {
    const qb = this.categoryRepo.createQueryBuilder('c');

    if (currentUser.role === Role.TEACHER) {
      if (currentUser.isIndependent) {
        qb.where(
          '(c.isSystem = true OR c.teacherId = :teacherId)',
          { teacherId: currentUser.id },
        );
      } else {
        qb.where(
          '(c.isSystem = true OR c.organizationId = :orgId)',
          { orgId: currentUser.organizationId },
        );
      }
    } else if (currentUser.role === Role.COURSE) {
      qb.where(
        '(c.isSystem = true OR c.organizationId = :orgId)',
        { orgId: currentUser.organizationId },
      );
    } else if (currentUser.role === Role.STUDENT) {
      const student = await this.studentRepo.findOne({
        where: { userId: currentUser.id },
      });

      if (student?.teacherId) {
        qb.where(
          '(c.isSystem = true OR c.teacherId = :teacherId)',
          { teacherId: student.teacherId },
        );
      } else if (student?.organizationId) {
        qb.where(
          '(c.isSystem = true OR c.organizationId = :orgId)',
          { orgId: student.organizationId },
        );
      } else {
        qb.where('c.isSystem = true');
      }
    } else if (currentUser.role === Role.PARENT) {
      const children = await this.studentRepo.find({
        where: { parentId: currentUser.id },
      });
      const teacherIds = [
        ...new Set(children.map((c) => c.teacherId).filter(Boolean)),
      ] as string[];

      if (teacherIds.length > 0) {
        qb.where(
          '(c.isSystem = true OR c.teacherId IN (:...teacherIds))',
          { teacherIds },
        );
      } else {
        qb.where('c.isSystem = true');
      }
    }
    // SUPER_ADMIN sees all — no where clause

    qb.orderBy('c.sortOrder', 'ASC').addOrderBy('c.createdAt', 'ASC');
    const categories = await qb.getMany();

    const enriched = await Promise.all(
      categories.map(async (cat) => {
        const materialCount = await this.materialRepo.count({
          where: { categoryId: cat.id },
        });
        return { ...cat, materialCount };
      }),
    );

    return { data: enriched };
  }

  async create(dto: CreateCategoryDto, currentUser: User) {
    const slug = toSlug(dto.name);

    const category = await this.categoryRepo.save(
      this.categoryRepo.create({
        name: dto.name,
        slug,
        icon: dto.icon ?? null,
        color: dto.color ?? '#6B7280',
        teacherId: currentUser.role === Role.TEACHER ? currentUser.id : null,
        organizationId: currentUser.organizationId ?? null,
        isSystem: false,
        sortOrder: dto.sortOrder ?? 50,
      }),
    );

    return { data: { ...category, materialCount: 0 } };
  }

  async update(id: string, dto: UpdateCategoryDto, currentUser: User) {
    const category = await this.categoryRepo.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Kateqoriya tapılmadı');

    if (category.isSystem && currentUser.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Sistem kateqoriyaları dəyişdirilə bilməz');
    }

    Object.assign(category, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.icon !== undefined && { icon: dto.icon }),
      ...(dto.color !== undefined && { color: dto.color }),
      ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
    });

    const saved = await this.categoryRepo.save(category);
    const materialCount = await this.materialRepo.count({
      where: { categoryId: saved.id },
    });
    return { data: { ...saved, materialCount } };
  }

  async remove(id: string, _currentUser: User) {
    const category = await this.categoryRepo.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Kateqoriya tapılmadı');

    if (category.isSystem) {
      throw new BadRequestException('Sistem kateqoriyaları silinə bilməz');
    }

    // Move materials to "other" system category
    const other = await this.categoryRepo.findOne({
      where: { slug: 'other', isSystem: true },
    });
    if (other) {
      await this.materialRepo
        .createQueryBuilder()
        .update(Material)
        .set({ categoryId: other.id })
        .where('category_id = :id', { id })
        .execute();
    }

    await this.categoryRepo.remove(category);
    return {
      data: null,
      message: 'Kateqoriya silindi. Materiallar "Digər"-ə köçürüldü.',
    };
  }

  async reorder(ids: string[]) {
    await Promise.all(
      ids.map((id, index) => this.categoryRepo.update(id, { sortOrder: index })),
    );
    return { data: { reordered: true } };
  }
}
