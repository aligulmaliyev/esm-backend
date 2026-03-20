import { Body, Controller, Get, NotFoundException, Param, Put, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role, AppModule } from '../../shared/types/enums';
import { User } from '../../users/user.entity';
import { Organization } from '../../organizations/organization.entity';
import { AuthService } from '../../auth/auth.service';
import { CourseStatsService } from './course-stats.service';

interface BrandingData {
  primaryColor?: string;
  accentColor?: string;
  logoText?: string;
  loginMessage?: string;
  logoUrl?: string;
}

@ApiTags('Course')
@ApiBearerAuth('JWT')
@Controller('course')
@Roles(Role.COURSE)
export class CourseStatsController {
  constructor(
    private readonly courseStatsService: CourseStatsService,
    private readonly authService: AuthService,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  @Get('stats')
  @ApiOperation({ summary: 'Org-wide statistics for course admin' })
  getCourseStats(@CurrentUser() user: User) {
    return this.courseStatsService.getCourseStats(user.organizationId!);
  }

  // ── Reports ──────────────────────────────────────────────────────────────────

  @Get('reports/summary')
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Report summary (students, attempts, avg score, pass rate)' })
  getReportSummary(
    @CurrentUser() user: User,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.courseStatsService.getReportSummary(user, startDate, endDate);
  }

  @Get('reports/monthly')
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Monthly attempt count + avg score for last N months' })
  getMonthlyStats(
    @CurrentUser() user: User,
    @Query('months') months?: string,
  ) {
    return this.courseStatsService.getMonthlyStats(user, Number(months ?? 6));
  }

  @Get('reports/classes')
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Per-class performance (students, avg score, attendance)' })
  getClassPerformance(@CurrentUser() user: User) {
    return this.courseStatsService.getClassPerformance(user);
  }

  @Get('reports/teachers')
  @Roles(Role.COURSE)
  @ApiOperation({ summary: 'Per-teacher performance (students, classes, avg score)' })
  getTeacherPerformance(@CurrentUser() user: User) {
    return this.courseStatsService.getTeacherPerformance(user);
  }

  @Get('dashboard/activity')
  @Roles(Role.COURSE)
  @ApiOperation({ summary: 'Recent course activity feed' })
  getRecentActivity(@CurrentUser() user: User) {
    return this.courseStatsService.getRecentActivity(user);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get course admin settings' })
  async getSettings(@CurrentUser() user: User) {
    const settings = await this.authService.getSettings(user.id);
    const defaults = {
      appearance: { theme: 'system', language: 'az', compactMode: false },
      notifications: {
        newTeacher: true,
        newStudent: true,
        examResults: true,
        lowScore: true,
        attendance: true,
        teacherMsg: false,
      },
    };
    return { data: { ...defaults, ...(settings as object) } };
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update course admin settings' })
  async updateSettings(
    @CurrentUser() user: User,
    @Body() body: Record<string, unknown>,
  ) {
    const updated = await this.authService.updateSettings(user.id, body);
    return { data: updated };
  }

  @Get('branding')
  @ApiOperation({ summary: 'Get organization branding settings' })
  async getBranding(@CurrentUser() user: User) {
    if (!user.organizationId) {
      return { data: {} };
    }
    const org = await this.orgRepo.findOne({
      where: { id: user.organizationId },
    });
    if (!org) throw new NotFoundException('Təşkilat tapılmadı');
    const branding = (org.settings?.branding ?? {}) as BrandingData;
    return { data: branding };
  }

  @Put('branding')
  @ApiOperation({ summary: 'Update organization branding settings' })
  async updateBranding(@CurrentUser() user: User, @Body() body: BrandingData) {
    if (!user.organizationId) {
      throw new NotFoundException('Təşkilat tapılmadı');
    }
    const org = await this.orgRepo.findOne({
      where: { id: user.organizationId },
    });
    if (!org) throw new NotFoundException('Təşkilat tapılmadı');

    const existingBranding = (org.settings?.branding ?? {}) as BrandingData;
    const updatedBranding: BrandingData = { ...existingBranding, ...body };
    const updatedSettings = {
      ...(org.settings ?? {}),
      branding: updatedBranding,
    };

    await this.orgRepo.update(user.organizationId, {
      settings: updatedSettings,
    });
    return { data: updatedBranding };
  }

  // ── Module configuration ────────────────────────────────────────────────────

  @Put('modules')
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Update own course enabled modules' })
  async updateModules(
    @CurrentUser() user: User,
    @Body() body: { enabledModules: AppModule[] },
  ) {
    if (user.isIndependent || !user.organizationId) {
      await this.userRepo.update(user.id, { enabledModules: body.enabledModules });
      return { data: { enabledModules: body.enabledModules } };
    }

    const org = await this.orgRepo.findOne({ where: { id: user.organizationId } });
    if (!org) throw new NotFoundException('Kurs tapılmadı');

    org.enabledModules = body.enabledModules;
    await this.orgRepo.save(org);

    return { data: { enabledModules: org.enabledModules } };
  }

  // ── Teacher module restrictions ─────────────────────────────────────────────

  @Get('teachers/:teacherId/modules')
  @ApiOperation({ summary: 'Get restricted modules for a linked teacher' })
  async getTeacherRestrictions(
    @Param('teacherId') teacherId: string,
    @CurrentUser() user: User,
  ) {
    if (!user.organizationId) throw new NotFoundException('Təşkilat tapılmadı');
    const org = await this.orgRepo.findOne({ where: { id: user.organizationId } });
    if (!org) throw new NotFoundException('Təşkilat tapılmadı');

    const restriction = (org.teacherRestrictions ?? []).find(
      (r) => r.teacherId === teacherId,
    );

    return { data: { restrictedModules: restriction?.restrictedModules ?? [] } };
  }

  @Put('teachers/:teacherId/modules')
  @ApiOperation({ summary: 'Update restricted modules for a linked teacher' })
  async updateTeacherRestrictions(
    @Param('teacherId') teacherId: string,
    @Body() body: { restrictedModules: AppModule[] },
    @CurrentUser() user: User,
  ) {
    if (!user.organizationId) throw new NotFoundException('Təşkilat tapılmadı');

    const [org, teacher] = await Promise.all([
      this.orgRepo.findOne({ where: { id: user.organizationId } }),
      this.userRepo.findOne({ where: { id: teacherId, organizationId: user.organizationId } }),
    ]);

    if (!org) throw new NotFoundException('Təşkilat tapılmadı');
    if (!teacher) throw new NotFoundException('Müəllim tapılmadı');

    const teacherName = `${teacher.firstName} ${teacher.lastName}`;
    const existing = org.teacherRestrictions ?? [];
    const idx = existing.findIndex((r) => r.teacherId === teacherId);

    if (body.restrictedModules.length === 0) {
      // No restrictions — remove entry entirely
      org.teacherRestrictions = existing.filter((r) => r.teacherId !== teacherId);
    } else if (idx >= 0) {
      existing[idx] = { teacherId, teacherName, restrictedModules: body.restrictedModules };
      org.teacherRestrictions = existing;
    } else {
      org.teacherRestrictions = [
        ...existing,
        { teacherId, teacherName, restrictedModules: body.restrictedModules },
      ];
    }

    await this.orgRepo.save(org);

    return { data: { teacherId, teacherName, restrictedModules: body.restrictedModules } };
  }
}
