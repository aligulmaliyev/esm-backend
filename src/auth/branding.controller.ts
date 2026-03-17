import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Patch,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Organization } from '../organizations/organization.entity';
import { User } from '../users/user.entity';
import { StorageService } from '../common/services/storage.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../shared/types/enums';

interface UpdateBrandingBody {
  primaryColor?: string;
  accentColor?: string;
  logoText?: string;
  loginMessage?: string;
  logoUrl?: string;
}

@ApiTags('Branding')
@ApiBearerAuth('JWT')
@Controller('course')
@Roles(Role.COURSE, Role.TEACHER)
export class BrandingController {
  constructor(
    @InjectRepository(Organization) private orgRepo: Repository<Organization>,
    private storage: StorageService,
  ) {}

  @Get('branding')
  @ApiOperation({ summary: 'Get course/teacher branding settings' })
  async getBranding(@CurrentUser() user: User) {
    if (user.role === Role.COURSE && user.organizationId) {
      const org = await this.orgRepo.findOne({ where: { id: user.organizationId } });
      return { data: org?.settings?.branding ?? {} };
    }
    return { data: {} };
  }

  @Put('branding')
  @ApiOperation({ summary: 'Update course/teacher branding (colors, logoText, loginMessage)' })
  async updateBranding(
    @CurrentUser() user: User,
    @Body() body: UpdateBrandingBody,
  ) {
    if (user.role === Role.COURSE && user.organizationId) {
      const org = await this.orgRepo.findOne({ where: { id: user.organizationId } });
      if (!org) throw new NotFoundException('Təşkilat tapılmadı');

      const { logoKey, ...rest } = org.settings?.branding ?? {};
      org.settings = {
        ...org.settings,
        branding: { ...rest, logoKey, ...body },
      };
      await this.orgRepo.save(org);
      return { data: org.settings?.branding ?? {} };
    }
    return { data: body };
  }

  @Patch('branding/logo')
  @ApiOperation({ summary: 'Upload/replace course or teacher logo' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  async uploadLogo(
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) throw new BadRequestException('Fayl tələb olunur');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.mimetype))
      throw new BadRequestException('Yalnız JPG, PNG, WebP, SVG icazəlidir');
    if (file.size > 5 * 1024 * 1024)
      throw new BadRequestException('Fayl 5MB limitini keçir');

    if (user.role === Role.COURSE && user.organizationId) {
      const org = await this.orgRepo.findOne({ where: { id: user.organizationId } });
      if (!org) throw new NotFoundException('Təşkilat tapılmadı');

      if (org.settings?.branding?.logoKey) {
        await this.storage.delete(org.settings.branding.logoKey);
      }

      const result = await this.storage.uploadLogo(
        file.buffer,
        file.originalname,
        file.mimetype,
        user,
      );

      org.settings = {
        ...org.settings,
        branding: { ...org.settings?.branding, logoUrl: result.url, logoKey: result.key },
      };
      await this.orgRepo.save(org);
      return { data: { logoUrl: result.url } };
    }

    // Independent teacher
    const result = await this.storage.uploadLogo(
      file.buffer,
      file.originalname,
      file.mimetype,
      user,
    );
    return { data: { logoUrl: result.url } };
  }

  @Delete('branding/logo')
  @ApiOperation({ summary: 'Remove course or teacher logo' })
  async removeLogo(@CurrentUser() user: User) {
    if (user.role === Role.COURSE && user.organizationId) {
      const org = await this.orgRepo.findOne({ where: { id: user.organizationId } });
      if (org?.settings?.branding?.logoKey) {
        await this.storage.delete(org.settings.branding.logoKey);
        org.settings = {
          ...org.settings,
          branding: {
            ...org.settings.branding,
            logoUrl: undefined,
            logoKey: undefined,
          },
        };
        await this.orgRepo.save(org);
      }
    }
    return { data: { logoUrl: null } };
  }
}
