import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Patch,
  Res,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MaterialService } from './material.service';
import {
  CreateMaterialDto,
  UpdateMaterialDto,
  MaterialFilterDto,
  AddVersionDto,
} from './dto/material.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { StorageService } from '../../common/services/storage.service';

@ApiTags('Materials')
@ApiBearerAuth('JWT')
@Controller('materials')
export class MaterialController {
  constructor(
    private materialService: MaterialService,
    private storageService: StorageService,
  ) {}

  // Static routes BEFORE :id param routes
  @Get('stats')
  @ApiOperation({ summary: 'Material stats for current user' })
  getStats(@CurrentUser() user: User) {
    return this.materialService.getStats(user);
  }

  @Get('flat')
  @ApiOperation({ summary: 'Flat list for linking (syllabus etc.)' })
  getFlatList(@Query('q') q: string | undefined, @CurrentUser() user: User) {
    return this.materialService.getFlatList(q, user);
  }

  @Get()
  @ApiOperation({ summary: 'List materials (role-filtered, paginated)' })
  findAll(@CurrentUser() user: User, @Query() filter: MaterialFilterDto) {
    return this.materialService.findAll(user, filter);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get single material (increments viewCount)' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.materialService.findOne(id, user);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download material file (streams from R2 with Content-Disposition: attachment)' })
  async downloadFile(
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const material = await this.materialService.findOneRaw(id);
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

  @Get(':id/analytics')
  @ApiOperation({
    summary: 'Get material analytics (view/download/bookmark counts)',
  })
  getAnalytics(@Param('id') id: string) {
    return this.materialService.getAnalytics(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create material' })
  create(@Body() dto: CreateMaterialDto, @CurrentUser() user: User) {
    return this.materialService.create(dto, user);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update material' })
  update(@Param('id') id: string, @Body() dto: UpdateMaterialDto) {
    return this.materialService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete material' })
  remove(@Param('id') id: string) {
    return this.materialService.remove(id);
  }

  @Patch(':id/pin')
  @ApiOperation({ summary: 'Toggle pin status' })
  togglePin(@Param('id') id: string) {
    return this.materialService.togglePin(id);
  }

  @Patch(':id/publish')
  @ApiOperation({ summary: 'Toggle publish status' })
  togglePublish(@Param('id') id: string) {
    return this.materialService.togglePublish(id);
  }

  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Duplicate material (title + " (kopiya)")' })
  duplicate(@Param('id') id: string, @CurrentUser() user: User) {
    return this.materialService.duplicate(id, user);
  }

  @Post(':id/version')
  @ApiOperation({ summary: 'Add new file version to material' })
  addVersion(@Param('id') id: string, @Body() dto: AddVersionDto) {
    return this.materialService.addVersion(id, dto);
  }

  @Patch(':id/assign')
  @ApiOperation({ summary: 'Assign material to classes, students, or org-wide' })
  assign(
    @Param('id') id: string,
    @Body()
    body: {
      classIds?: string[];
      studentIds?: string[];
      isOrganizationWide?: boolean;
    },
  ) {
    return this.materialService.assign(id, body);
  }
}
