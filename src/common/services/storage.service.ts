import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as crypto from 'crypto';
import * as path from 'path';
import * as sharp from 'sharp';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

export type StorageFolder =
  | 'materials'
  | 'homework'
  | 'homework-references'
  | 'homework-samples'
  | 'homework-submissions'
  | 'attachments'
  | 'avatars'
  | 'questions';

// Folders that always use a fixed subfolder path instead of MIME-type-based routing
const FIXED_SUBFOLDER: Partial<Record<StorageFolder, string>> = {
  'homework-references': 'homeworks/references',
  'homework-samples': 'homeworks/samples',
  'homework-submissions': 'homeworks/submissions',
};

export interface UploadResult {
  key: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  key: string;
  publicUrl: string;
}

export interface StorageUsage {
  totalBytes: number;
  fileCount: number;
  formatted: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicUrl: string;

  constructor(private config: ConfigService) {
    const accountId = this.config.get<string>('R2_ACCOUNT_ID') ?? '';
    this.bucket = this.config.get<string>('R2_BUCKET_NAME') ?? 'ems-files';
    this.publicUrl = this.config.get<string>('R2_PUBLIC_URL') ?? '';

    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: this.config.get<string>('R2_ACCESS_KEY_ID') ?? '',
        secretAccessKey: this.config.get<string>('R2_SECRET_ACCESS_KEY') ?? '',
      },
    });
  }

  // ── Owner resolution ─────────────────────────────────────────────────────────

  resolveOwnerPrefix(user: Pick<User, 'id' | 'role' | 'isIndependent' | 'organizationId'>): string {
    if (user.role === Role.SUPER_ADMIN) return 'system';

    if (user.role === Role.COURSE) {
      return `org_${user.organizationId ?? user.id}`;
    }

    if (user.role === Role.TEACHER) {
      if (user.isIndependent || !user.organizationId) {
        return `usr_${user.id}`;
      }
      return `org_${user.organizationId}`;
    }

    // STUDENT / PARENT — fall under their org or teacher
    if (user.organizationId) {
      return `org_${user.organizationId}`;
    }
    return `usr_${user.id}`;
  }

  buildKey(ownerPrefix: string, folder: StorageFolder, originalName: string, mimeType?: string): string {
    const ext = path.extname(originalName).toLowerCase();
    const subfolder = FIXED_SUBFOLDER[folder] ?? (mimeType ? this.resolveSubfolder(mimeType) : folder);
    return `${ownerPrefix}/${subfolder}/${crypto.randomUUID()}${ext}`;
  }

  private resolveSubfolder(mimeType: string): string {
    if (mimeType === 'application/pdf') return 'pdf';

    if (mimeType.startsWith('image/')) return 'images';

    if (mimeType.startsWith('audio/')) return 'audio';

    if ([
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/csv',
    ].includes(mimeType)) return 'documents';

    if ([
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ].includes(mimeType)) return 'spreadsheets';

    if ([
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ].includes(mimeType)) return 'presentations';

    if ([
      'application/zip',
      'application/x-rar-compressed',
      'application/gzip',
    ].includes(mimeType)) return 'archives';

    return 'other';
  }

  // ── Upload ───────────────────────────────────────────────────────────────────

  async upload(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    folder: StorageFolder,
    currentUser?: Pick<User, 'id' | 'role' | 'isIndependent' | 'organizationId'>,
  ): Promise<UploadResult> {
    const ownerPrefix = currentUser ? this.resolveOwnerPrefix(currentUser) : 'system';
    const key = this.buildKey(ownerPrefix, folder, originalName, mimeType);

    let body = buffer;
    if (this.isImage(mimeType) && mimeType !== 'image/svg+xml') {
      try {
        const metadata = await sharp(buffer).metadata();
        if (metadata.width && metadata.width > 1920) {
          body = await sharp(buffer)
            .resize(1920, null, { withoutEnlargement: true })
            .toBuffer();
        }
      } catch {
        // skip optimization if sharp fails (e.g. unsupported format)
      }
    }

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
        ContentLength: body.length,
      }),
    );

    return {
      key,
      url: `${this.publicUrl}/${key}`,
      fileName: originalName,
      fileSize: body.length,
      mimeType,
    };
  }

  async uploadAvatar(
    buffer: Buffer,
    originalName: string,
    _mimeType: string,
  ): Promise<UploadResult> {
    const key = `system/avatars/${crypto.randomUUID()}.jpg`;

    let body = buffer;
    try {
      body = await sharp(buffer)
        .resize(400, 400, { fit: 'cover' })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      // fallback: upload raw
    }

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: 'image/jpeg',
        ContentLength: body.length,
      }),
    );

    return {
      key,
      url: `${this.publicUrl}/${key}`,
      fileName: originalName,
      fileSize: body.length,
      mimeType: 'image/jpeg',
    };
  }

  async uploadLogo(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    currentUser: Pick<User, 'id' | 'role' | 'isIndependent' | 'organizationId'>,
  ): Promise<UploadResult> {
    const ownerPrefix = this.resolveOwnerPrefix(currentUser);
    const ext = path.extname(originalName).toLowerCase();

    let body = buffer;
    if (mimeType !== 'image/svg+xml' && this.isImage(mimeType)) {
      try {
        const metadata = await sharp(buffer).metadata();
        if (metadata.width && metadata.width > 800) {
          body = await sharp(buffer)
            .resize(800, null, { withoutEnlargement: true })
            .toBuffer();
        }
      } catch {
        // use original buffer
      }
    }

    const key = `${ownerPrefix}/branding/${crypto.randomUUID()}${ext}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
        ContentLength: body.length,
        CacheControl: 'public, max-age=31536000',
      }),
    );

    return {
      key,
      url: `${this.publicUrl}/${key}`,
      fileName: originalName,
      fileSize: body.length,
      mimeType,
    };
  }

  async uploadMultiple(
    files: Array<{ buffer: Buffer; originalName: string; mimeType: string }>,
    folder: StorageFolder,
    currentUser?: Pick<User, 'id' | 'role' | 'isIndependent' | 'organizationId'>,
  ): Promise<UploadResult[]> {
    return Promise.all(
      files.map((f) => this.upload(f.buffer, f.originalName, f.mimeType, folder, currentUser)),
    );
  }

  // ── Presigned ────────────────────────────────────────────────────────────────

  async getPresignedUploadUrl(
    folder: StorageFolder,
    originalName: string,
    mimeType: string,
    currentUser?: Pick<User, 'id' | 'role' | 'isIndependent' | 'organizationId'>,
    expiresIn = 600,
  ): Promise<PresignedUploadResult> {
    const ownerPrefix = currentUser ? this.resolveOwnerPrefix(currentUser) : 'system';
    const key = this.buildKey(ownerPrefix, folder, originalName, mimeType);

    const uploadUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: mimeType,
      }),
      { expiresIn },
    );

    return {
      uploadUrl,
      key,
      publicUrl: `${this.publicUrl}/${key}`,
    };
  }

  // ── Delete ───────────────────────────────────────────────────────────────────

  async delete(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (err) {
      this.logger.warn(`Failed to delete R2 object ${key}: ${String(err)}`);
    }
  }

  async deleteAllByOwner(ownerPrefix: string): Promise<number> {
    let deletedCount = 0;
    let continuationToken: string | undefined;

    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: `${ownerPrefix}/`,
          ContinuationToken: continuationToken,
        }),
      );

      const keys = (response.Contents ?? [])
        .map((obj) => obj.Key)
        .filter((k): k is string => !!k);

      if (keys.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: { Objects: keys.map((Key) => ({ Key })) },
          }),
        );
        deletedCount += keys.length;
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return deletedCount;
  }

  // ── Usage ────────────────────────────────────────────────────────────────────

  async getStorageUsage(ownerPrefix: string): Promise<StorageUsage> {
    let totalBytes = 0;
    let fileCount = 0;
    let continuationToken: string | undefined;

    do {
      const response = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: `${ownerPrefix}/`,
          ContinuationToken: continuationToken,
        }),
      );

      for (const obj of response.Contents ?? []) {
        totalBytes += obj.Size ?? 0;
        fileCount++;
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return { totalBytes, fileCount, formatted: this.formatSize(totalBytes) };
  }

  // ── Misc ─────────────────────────────────────────────────────────────────────

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async getFileStream(key: string): Promise<NodeJS.ReadableStream> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    const response = await this.client.send(command);
    return response.Body as NodeJS.ReadableStream;
  }

  async getSignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn },
    );
  }

  getPublicUrl(key: string): string {
    return `${this.publicUrl}/${key}`;
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private isImage(mimeType: string): boolean {
    return mimeType.startsWith('image/');
  }
}
