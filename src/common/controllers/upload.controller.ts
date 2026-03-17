import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiConsumes } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { StorageService, StorageFolder } from '../services/storage.service';
import { CurrentUser } from '../decorators/current-user.decorator';
import { User } from '../../users/user.entity';

const HOMEWORK_FILE_MIME = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/zip',
];

const ALLOWED_MIME: Record<StorageFolder, string[]> = {
  materials: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    'audio/mpeg',
    'audio/wav',
    'application/zip',
    'application/x-rar-compressed',
    'text/plain',
    'text/csv',
  ],
  homework: HOMEWORK_FILE_MIME,
  'homework-references': HOMEWORK_FILE_MIME,
  'homework-samples': HOMEWORK_FILE_MIME,
  'homework-submissions': HOMEWORK_FILE_MIME,
  attachments: [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'audio/mpeg',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'text/plain',
  ],
  avatars: ['image/jpeg', 'image/png', 'image/webp'],
  questions: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    'application/pdf',
  ],
};

const MAX_SIZE: Record<StorageFolder, number> = {
  materials: 100 * 1024 * 1024,
  homework: 50 * 1024 * 1024,
  'homework-references': 50 * 1024 * 1024,
  'homework-samples': 50 * 1024 * 1024,
  'homework-submissions': 50 * 1024 * 1024,
  attachments: 25 * 1024 * 1024,
  avatars: 5 * 1024 * 1024,
  questions: 10 * 1024 * 1024,
};

interface PresignedBody {
  folder: StorageFolder;
  fileName: string;
  mimeType: string;
}

@ApiTags('Upload')
@Controller('upload')
export class UploadController {
  constructor(private readonly storage: StorageService) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async uploadOne(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('folder') folderParam: string | undefined,
    @CurrentUser() currentUser: User,
  ) {
    if (!file) throw new BadRequestException('Fayl tələb olunur');

    const folder = (folderParam ?? 'attachments') as StorageFolder;
    this.validateFile(file, folder);

    const result = await this.storage.upload(
      file.buffer,
      file.originalname,
      file.mimetype,
      folder,
      currentUser,
    );
    return { data: { ...result, sizeFormatted: this.storage.formatSize(result.fileSize) } };
  }

  @Post('multiple')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 10, { storage: memoryStorage() }))
  async uploadMany(
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Query('folder') folderParam: string | undefined,
    @CurrentUser() currentUser: User,
  ) {
    if (!files || files.length === 0)
      throw new BadRequestException('Fayllar tələb olunur');

    const folder = (folderParam ?? 'attachments') as StorageFolder;
    files.forEach((f) => this.validateFile(f, folder));

    const results = await this.storage.uploadMultiple(
      files.map((f) => ({
        buffer: f.buffer,
        originalName: f.originalname,
        mimeType: f.mimetype,
      })),
      folder,
      currentUser,
    );
    return { data: results };
  }

  @Post('presigned')
  async getPresignedUrl(
    @Body() body: PresignedBody,
    @CurrentUser() currentUser: User,
  ) {
    const { folder, fileName, mimeType } = body;

    const allowed = ALLOWED_MIME[folder];
    if (!allowed) throw new BadRequestException('Yanlış folder');
    if (!allowed.includes(mimeType))
      throw new BadRequestException('Bu fayl növü dəstəklənmir');

    const result = await this.storage.getPresignedUploadUrl(
      folder,
      fileName,
      mimeType,
      currentUser,
    );
    return { data: result };
  }

  @Get('usage')
  async getUsage(@CurrentUser() currentUser: User) {
    const ownerPrefix = this.storage.resolveOwnerPrefix(currentUser);
    const usage = await this.storage.getStorageUsage(ownerPrefix);
    return { data: usage };
  }

  private validateFile(file: Express.Multer.File, folder: StorageFolder) {
    const allowed = ALLOWED_MIME[folder] ?? ALLOWED_MIME.attachments;
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException(
        `Bu fayl növü (${file.mimetype}) dəstəklənmir`,
      );
    }
    const maxSize = MAX_SIZE[folder] ?? MAX_SIZE.attachments;
    if (file.size > maxSize) {
      throw new BadRequestException(
        `Fayl həcmi ${this.storage.formatSize(maxSize)} limitini keçir`,
      );
    }
  }
}
