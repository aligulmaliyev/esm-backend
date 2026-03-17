import { Controller, Get, Post, Param, Query, Res, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MaterialService } from './material.service';
import { MaterialFilterDto } from './dto/material.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';
import { StorageService } from '../../common/services/storage.service';

@ApiTags('Student Materials')
@ApiBearerAuth('JWT')
@Controller('student/materials')
@Roles(Role.STUDENT)
export class StudentMaterialController {
  constructor(
    private materialService: MaterialService,
    private storageService: StorageService,
  ) {}

  // Static routes BEFORE :id param routes
  @Get('recent')
  @ApiOperation({
    summary: 'Recently viewed materials (placeholder — returns empty)',
  })
  getRecent() {
    return { data: [] };
  }

  @Get('bookmarked')
  @ApiOperation({ summary: 'Materials bookmarked by student' })
  getBookmarked(@CurrentUser() user: User) {
    return this.materialService.getBookmarked(user);
  }

  @Get()
  @ApiOperation({ summary: "Get published materials for student's class" })
  getStudentMaterials(
    @CurrentUser() user: User,
    @Query() filter: MaterialFilterDto,
  ) {
    return this.materialService.getStudentMaterials(user, filter);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get single material (student view, increments viewCount)',
  })
  getStudentById(@Param('id') id: string, @CurrentUser() user: User) {
    return this.materialService.getStudentById(id, user);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download material file (student, streams from R2)' })
  async downloadFile(
    @Param('id') id: string,
    @Res() res: Response,
    @CurrentUser() user: User,
  ) {
    const material = await this.materialService.findStudentMaterialRaw(id, user);
    if (!material?.fileKey) throw new NotFoundException('Fayl tapılmadı');

    await this.materialService.trackDownloadCount(id);

    const stream = await this.storageService.getFileStream(material.fileKey);
    res.set({
      'Content-Type': material.mimeType ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(material.fileName ?? 'file')}"`,
      ...(material.fileSize ? { 'Content-Length': material.fileSize.toString() } : {}),
    });
    (stream as NodeJS.ReadableStream & { pipe: (dest: Response) => void }).pipe(res);
  }

  @Post(':id/bookmark')
  @ApiOperation({ summary: 'Toggle bookmark on material' })
  toggleBookmark(@Param('id') id: string, @CurrentUser() user: User) {
    return this.materialService.toggleBookmark(id, user.id);
  }

  @Post(':id/download')
  @ApiOperation({
    summary: 'Track material download (increments downloadCount)',
  })
  trackDownload(@Param('id') id: string) {
    return this.materialService.trackDownload(id);
  }
}
