import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import { Material, MaterialVersion } from './entities/material.entity';
import { Student } from '../student/entities/student.entity';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';
import { StorageService } from '../../common/services/storage.service';
import {
  CreateMaterialDto,
  UpdateMaterialDto,
  MaterialFilterDto,
  AddVersionDto,
} from './dto/material.dto';

function paginateMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasNext: page * limit < total,
    hasPrev: page > 1,
  };
}

@Injectable()
export class MaterialService {
  constructor(
    @InjectRepository(Material) private materialRepo: Repository<Material>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    private readonly storage: StorageService,
  ) {}

  // ── Response mapper ──────────────────────────────────────────────────────────

  private toResponse(mat: Material, isBookmarked?: boolean) {
    return {
      id: mat.id,
      teacherId: mat.teacherId,
      teacherName: mat.teacher
        ? `${mat.teacher.firstName} ${mat.teacher.lastName}`
        : mat.teacherName,
      teacherAvatarUrl: mat.teacher?.avatarUrl ?? undefined,

      title: mat.title,
      description: mat.description ?? undefined,
      categoryId: mat.categoryId,
      category: mat.categoryEntity
        ? {
            id: mat.categoryEntity.id,
            name: mat.categoryEntity.name,
            slug: mat.categoryEntity.slug,
            icon: mat.categoryEntity.icon,
            color: mat.categoryEntity.color,
          }
        : undefined,
      fileType: mat.fileType,

      fileUrl: mat.fileUrl ?? undefined,
      fileName: mat.fileName ?? undefined,
      fileSize: mat.fileSize ?? undefined,
      mimeType: mat.mimeType ?? undefined,
      thumbnailUrl: mat.thumbnailUrl ?? undefined,

      linkUrl: mat.linkUrl ?? undefined,
      linkDescription: mat.linkDescription ?? undefined,

      classIds: mat.classIds,
      studentIds: mat.studentIds,
      isOrganizationWide: mat.isOrganizationWide,

      isPinned: mat.isPinned,
      isPublished: mat.isPublished,

      version: mat.version,
      versionHistory: mat.versionHistory,

      viewCount: mat.viewCount,
      downloadCount: mat.downloadCount,
      bookmarkCount: mat.bookmarkCount,
      isBookmarked: isBookmarked,

      uploadedAt: mat.createdAt?.toISOString(),
      updatedAt: mat.updatedAt?.toISOString() ?? undefined,
    };
  }

  // ── Shared filter builder ────────────────────────────────────────────────────

  private applyFilters(
    qb: ReturnType<typeof this.materialRepo.createQueryBuilder>,
    filter: MaterialFilterDto,
  ) {
    if (filter.categoryId)
      qb.andWhere('m.category_id = :categoryId', { categoryId: filter.categoryId });
    if (filter.fileType)
      qb.andWhere('m.file_type = :fileType', { fileType: filter.fileType });
    if (filter.classId)
      qb.andWhere(':classId = ANY(m.class_ids)', { classId: filter.classId });
    if (filter.search)
      qb.andWhere('(m.title ILIKE :s OR m.description ILIKE :s)', {
        s: `%${filter.search}%`,
      });

    const sort = filter.sort ?? 'uploadedAt';
    if (sort === 'title') qb.orderBy('m.title', 'ASC');
    else if (sort === 'viewCount') qb.orderBy('m.viewCount', 'DESC');
    else if (sort === 'downloadCount') qb.orderBy('m.downloadCount', 'DESC');
    else qb.orderBy('m.createdAt', 'DESC');

    // Pinned always first
    qb.addOrderBy('m.isPinned', 'DESC');
  }

  // ── Teacher / Course / Admin ─────────────────────────────────────────────────

  async findAll(user: User, filter: MaterialFilterDto) {
    const page = Number(filter.page ?? 1);
    const limit = Number(filter.limit ?? 20);

    const qb = this.materialRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.teacher', 'teacher')
      .leftJoinAndSelect('m.categoryEntity', 'categoryEntity');

    if (user.role === Role.TEACHER) {
      qb.where('m.teacher_id = :tid', { tid: user.id });
    } else if (user.role === Role.COURSE) {
      qb.where('m.organization_id = :orgId', { orgId: user.organizationId });
    }

    this.applyFilters(qb, filter);

    const [materials, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: materials.map((m) => this.toResponse(m)),
      meta: paginateMeta(total, page, limit),
    };
  }

  async getStats(user: User) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const base = this.materialRepo.createQueryBuilder('m');
    if (user.role === Role.TEACHER)
      base.where('m.teacher_id = :tid', { tid: user.id });
    else if (user.role === Role.COURSE)
      base.where('m.organization_id = :orgId', { orgId: user.organizationId });

    const [total, thisMonth, sumRow, topMat] = await Promise.all([
      base.clone().getCount(),
      base
        .clone()
        .andWhere('m.created_at >= :start', { start: monthStart })
        .getCount(),
      base
        .clone()
        .select('SUM(m.view_count)', 'total')
        .getRawOne<{ total: string | null }>(),
      base.clone().orderBy('m.view_count', 'DESC').take(1).getOne(),
    ]);

    return {
      data: {
        total,
        thisMonth,
        totalViews: Number(sumRow?.total ?? 0),
        topMaterial: topMat?.title ?? null,
      },
    };
  }

  async findOne(id: string, currentUser?: User) {
    const mat = await this.materialRepo.findOne({
      where: { id },
      relations: ['teacher', 'categoryEntity'],
    });
    if (!mat) throw new NotFoundException('Material tapılmadı');

    // Increment view count
    await this.materialRepo.increment({ id }, 'viewCount', 1);
    mat.viewCount += 1;

    // isBookmarked for the calling user
    const isBookmarked = currentUser
      ? mat.bookmarkedBy.includes(currentUser.id)
      : undefined;

    return { data: this.toResponse(mat, isBookmarked) };
  }

  async create(dto: CreateMaterialDto, user: User) {
    const mat = await this.materialRepo.save(
      this.materialRepo.create({
        teacherId: user.id,
        teacherName: `${user.firstName} ${user.lastName}`,
        organizationId: user.organizationId ?? null,
        title: dto.title,
        description: dto.description ?? null,
        categoryId: dto.categoryId ?? null,
        fileType: dto.fileType ?? null,
        fileUrl: dto.fileUrl ?? null,
        fileKey: dto.fileKey ?? null,
        fileName: dto.fileName ?? null,
        fileSize: dto.fileSize ?? null,
        mimeType: dto.mimeType ?? null,
        thumbnailUrl: null,
        linkUrl: dto.linkUrl ?? null,
        linkDescription: dto.linkDescription ?? null,
        classIds: dto.classIds ?? [],
        isPublished: dto.isPublished ?? true,
        isPinned: dto.isPinned ?? false,
        bookmarkedBy: [],
        viewCount: 0,
        downloadCount: 0,
        bookmarkCount: 0,
        version: 1,
        versionHistory: [],
      }),
    );
    return { data: this.toResponse(mat) };
  }

  async update(id: string, dto: UpdateMaterialDto) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');
    Object.assign(mat, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
      ...(dto.fileType !== undefined && { fileType: dto.fileType }),
      ...(dto.fileUrl !== undefined && { fileUrl: dto.fileUrl }),
      ...(dto.fileKey !== undefined && { fileKey: dto.fileKey }),
      ...(dto.fileName !== undefined && { fileName: dto.fileName }),
      ...(dto.fileSize !== undefined && { fileSize: dto.fileSize }),
      ...(dto.mimeType !== undefined && { mimeType: dto.mimeType }),
      ...(dto.linkUrl !== undefined && { linkUrl: dto.linkUrl }),
      ...(dto.linkDescription !== undefined && {
        linkDescription: dto.linkDescription,
      }),
      ...(dto.classIds !== undefined && { classIds: dto.classIds }),
      ...(dto.isPublished !== undefined && { isPublished: dto.isPublished }),
      ...(dto.isPinned !== undefined && { isPinned: dto.isPinned }),
    });
    const saved = await this.materialRepo.save(mat);
    return { data: this.toResponse(saved) };
  }

  async remove(id: string) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');
    if (mat.fileKey) {
      await this.storage.delete(mat.fileKey);
    }
    await this.materialRepo.remove(mat);
    return { data: { id } };
  }

  async togglePin(id: string) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');
    mat.isPinned = !mat.isPinned;
    const saved = await this.materialRepo.save(mat);
    return { data: this.toResponse(saved) };
  }

  async togglePublish(id: string) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');
    mat.isPublished = !mat.isPublished;
    const saved = await this.materialRepo.save(mat);
    return { data: this.toResponse(saved) };
  }

  async duplicate(id: string, user: User) {
    const src = await this.materialRepo.findOne({ where: { id } });
    if (!src) throw new NotFoundException('Material tapılmadı');

    const copy = this.materialRepo.create({
      ...src,
      id: undefined as unknown as string,
      title: `${src.title} (kopiya)`,
      viewCount: 0,
      downloadCount: 0,
      bookmarkCount: 0,
      isPinned: false,
      bookmarkedBy: [],
      version: 1,
      versionHistory: [],
      teacherId: user.id,
      teacherName: `${user.firstName} ${user.lastName}`,
    });
    const saved = await this.materialRepo.save(copy);
    return { data: this.toResponse(saved) };
  }

  async getAnalytics(id: string) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');

    return {
      data: {
        materialId: mat.id,
        totalViews: mat.viewCount,
        uniqueViews: Math.floor(mat.viewCount * 0.8), // approximation until tracking table
        totalDownloads: mat.downloadCount,
        viewsByDate: [] as { date: string; count: number }[],
        topViewers: [] as { studentName: string; viewCount: number }[],
      },
    };
  }

  async addVersion(id: string, dto: AddVersionDto) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');

    // Archive current file as a version entry
    if (mat.fileUrl && mat.fileName && mat.fileSize) {
      const currentVersion: MaterialVersion = {
        version: mat.version,
        fileUrl: mat.fileUrl,
        fileName: mat.fileName,
        fileSize: mat.fileSize,
        uploadedAt: mat.updatedAt?.toISOString() ?? mat.createdAt.toISOString(),
      };
      mat.versionHistory = [...mat.versionHistory, currentVersion];
    }

    mat.version += 1;
    mat.fileUrl = dto.fileUrl;
    mat.fileName = dto.fileName;
    mat.fileSize = dto.fileSize;

    const saved = await this.materialRepo.save(mat);
    return {
      data: this.toResponse(saved),
      message: `Versiya ${saved.version} yükləndi`,
    };
  }

  async getFlatList(search?: string, user?: User) {
    const qb = this.materialRepo
      .createQueryBuilder('m')
      .select(['m.id', 'm.title', 'm.categoryId', 'm.fileType']);
    if (user?.role === Role.TEACHER)
      qb.where('m.teacher_id = :tid', { tid: user.id });
    if (search) qb.andWhere('m.title ILIKE :s', { s: `%${search}%` });
    const data = await qb.getMany();
    return {
      data: data.map((m) => ({ id: m.id, title: m.title, categoryId: m.categoryId })),
    };
  }

  // ── Student ──────────────────────────────────────────────────────────────────

  async getStudentMaterials(user: User, filter: MaterialFilterDto) {
    const page = Number(filter.page ?? 1);
    const limit = Number(filter.limit ?? 20);

    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student) return { data: [], meta: paginateMeta(0, page, limit) };

    const qb = this.materialRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.teacher', 'teacher')
      .leftJoinAndSelect('m.categoryEntity', 'categoryEntity')
      .where(
        new Brackets((qb2) => {
          qb2.where(':studentId = ANY(m.student_ids)', {
            studentId: student.id,
          });
          if (student.classId) {
            qb2.orWhere(':classId = ANY(m.class_ids)', {
              classId: student.classId,
            });
          }
          if (student.organizationId) {
            qb2.orWhere(
              '(m.is_organization_wide = true AND m.organization_id = :orgId)',
              { orgId: student.organizationId },
            );
          }
          if (student.teacherId) {
            qb2.orWhere(
              '(m.is_organization_wide = true AND m.teacher_id = :teacherId)',
              { teacherId: student.teacherId },
            );
          }
        }),
      )
      .andWhere('m.is_published = true');

    if (filter.bookmarked) {
      qb.andWhere(':uid = ANY(m.bookmarked_by)', { uid: user.id });
    }

    this.applyFilters(qb, { ...filter, classId: undefined });
    const [materials, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: materials.map((m) =>
        this.toResponse(m, m.bookmarkedBy.includes(user.id)),
      ),
      meta: paginateMeta(total, page, limit),
    };
  }

  async getStudentById(id: string, user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student) throw new ForbiddenException('Tələbə tapılmadı');

    const mat = await this.materialRepo.findOne({
      where: { id },
      relations: ['teacher', 'categoryEntity'],
    });
    if (!mat) throw new NotFoundException('Material tapılmadı');

    const orgWide =
      mat.isOrganizationWide &&
      (
        (student.organizationId != null && mat.organizationId === student.organizationId) ||
        (student.teacherId != null && mat.teacherId === student.teacherId)
      );
    const hasAccess =
      mat.isPublished &&
      (orgWide ||
        (student.classId != null && mat.classIds.includes(student.classId)) ||
        mat.studentIds.includes(student.id));
    if (!hasAccess) {
      throw new NotFoundException('Material tapılmadı');
    }

    await this.materialRepo.increment({ id }, 'viewCount', 1);
    mat.viewCount += 1;

    return {
      data: this.toResponse(mat, mat.bookmarkedBy.includes(user.id)),
    };
  }

  async getBookmarked(user: User) {
    const student = await this.studentRepo.findOne({
      where: { userId: user.id },
    });
    if (!student?.classId) return { data: [] };

    const materials = await this.materialRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.teacher', 'teacher')
      .where(':uid = ANY(m.bookmarked_by)', { uid: user.id })
      .andWhere('m.is_published = true')
      .orderBy('m.created_at', 'DESC')
      .getMany();

    return {
      data: materials.map((m) => this.toResponse(m, true)),
    };
  }

  async toggleBookmark(id: string, userId: string) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');

    const idx = mat.bookmarkedBy.indexOf(userId);
    const bookmarked = idx < 0;

    if (bookmarked) {
      mat.bookmarkedBy.push(userId);
      mat.bookmarkCount = Math.max(0, mat.bookmarkCount + 1);
    } else {
      mat.bookmarkedBy.splice(idx, 1);
      mat.bookmarkCount = Math.max(0, mat.bookmarkCount - 1);
    }

    await this.materialRepo.save(mat);
    return { data: { bookmarked } };
  }

  async trackDownload(id: string) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');
    await this.materialRepo.increment({ id }, 'downloadCount', 1);
    return { data: { tracked: true } };
  }

  async findOneRaw(id: string): Promise<Material | null> {
    return this.materialRepo.findOne({ where: { id } });
  }

  async trackDownloadCount(id: string): Promise<void> {
    await this.materialRepo.increment({ id }, 'downloadCount', 1);
  }

  async findStudentMaterialRaw(id: string, user: User): Promise<Material | null> {
    const student = await this.studentRepo.findOne({ where: { userId: user.id } });
    if (!student) return null;
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) return null;
    const orgWide =
      mat.isOrganizationWide &&
      (
        (student.organizationId != null && mat.organizationId === student.organizationId) ||
        (student.teacherId != null && mat.teacherId === student.teacherId)
      );
    const hasAccess =
      mat.isPublished &&
      (orgWide ||
        (student.classId != null && mat.classIds.includes(student.classId)) ||
        mat.studentIds.includes(student.id));
    if (!hasAccess) return null;
    return mat;
  }

  async assign(
    id: string,
    dto: {
      classIds?: string[];
      studentIds?: string[];
      isOrganizationWide?: boolean;
    },
  ) {
    const mat = await this.materialRepo.findOne({ where: { id } });
    if (!mat) throw new NotFoundException('Material tapılmadı');
    if (dto.classIds !== undefined) mat.classIds = dto.classIds;
    if (dto.studentIds !== undefined) mat.studentIds = dto.studentIds;
    if (dto.isOrganizationWide !== undefined)
      mat.isOrganizationWide = dto.isOrganizationWide;
    const saved = await this.materialRepo.save(mat);
    return { data: this.toResponse(saved) };
  }
}
