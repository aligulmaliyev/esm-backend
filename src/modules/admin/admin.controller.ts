import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../shared/types/enums';
import { AdminService } from './admin.service';
import {
  CreateCourseDto,
  UpdateCourseDto,
  StatusDto,
  CreateIndependentTeacherDto,
  UpdateIndependentTeacherDto,
  AdminUserFilterDto,
  AdminListFilterDto,
} from './dto/admin.dto';
import { AppModule } from '../../shared/types/enums';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@Controller('admin')
@Roles(Role.SUPER_ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ── Stats ──────────────────────────────────────────────────────────────────

  @Get('stats')
  @ApiOperation({ summary: 'Platform-wide statistics' })
  getStats() {
    return this.adminService.getStats();
  }

  // ── Analytics ──────────────────────────────────────────────────────────────

  @Get('analytics/overview')
  @ApiOperation({ summary: 'Analytics dashboard data' })
  getAnalytics() {
    return this.adminService.getAnalytics();
  }

  // ── Audit Log ──────────────────────────────────────────────────────────────

  @Get('audit-log')
  @ApiOperation({ summary: 'Paginated audit log' })
  getAuditLog(@Query() filter: AdminListFilterDto) {
    return this.adminService.getAuditLog(filter);
  }

  // ── Courses ────────────────────────────────────────────────────────────────

  @Get('courses')
  @ApiOperation({ summary: 'List all organizations/courses (paginated)' })
  getCourses(@Query() filter: AdminListFilterDto) {
    return this.adminService.getCourses(filter);
  }

  @Post('courses')
  @ApiOperation({ summary: 'Create a new course + admin user' })
  createCourse(@Body() dto: CreateCourseDto) {
    return this.adminService.createCourse(dto);
  }

  @Put('courses/:id')
  @ApiOperation({ summary: 'Update course details' })
  updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.adminService.updateCourse(id, dto);
  }

  @Get('courses/:id/modules')
  @ApiOperation({ summary: 'Get enabled modules for a course' })
  getCourseModules(@Param('id') id: string) {
    return this.adminService.getCourseModules(id);
  }

  @Put('courses/:id/modules')
  @ApiOperation({ summary: 'Update enabled modules for a course' })
  updateCourseModules(
    @Param('id') id: string,
    @Body() body: { enabledModules: AppModule[] },
  ) {
    return this.adminService.updateCourseModules(id, body.enabledModules);
  }

  @Patch('courses/:id/status')
  @ApiOperation({ summary: 'Activate/deactivate course' })
  setCourseStatus(@Param('id') id: string, @Body() dto: StatusDto) {
    return this.adminService.setCourseStatus(id, dto);
  }

  // ── Users ──────────────────────────────────────────────────────────────────

  @Get('users')
  @ApiOperation({ summary: 'List all users (paginated, filterable by role)' })
  getUsers(@Query() filter: AdminUserFilterDto) {
    return this.adminService.getUsers(filter);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Activate/deactivate a user' })
  setUserStatus(@Param('id') id: string, @Body() dto: StatusDto) {
    return this.adminService.setUserStatus(id, dto);
  }

  // ── Independent Teachers ───────────────────────────────────────────────────

  @Get('independent-teachers')
  @ApiOperation({ summary: 'List independent teachers (paginated)' })
  getIndependentTeachers(@Query() filter: AdminListFilterDto) {
    return this.adminService.getIndependentTeachers(filter);
  }

  @Post('independent-teachers')
  @ApiOperation({ summary: 'Create an independent teacher account' })
  createIndependentTeacher(@Body() dto: CreateIndependentTeacherDto) {
    return this.adminService.createIndependentTeacher(dto);
  }

  @Put('independent-teachers/:id')
  @ApiOperation({ summary: 'Update independent teacher details' })
  updateIndependentTeacher(
    @Param('id') id: string,
    @Body() dto: UpdateIndependentTeacherDto,
  ) {
    return this.adminService.updateIndependentTeacher(id, dto);
  }

  @Patch('independent-teachers/:id/status')
  @ApiOperation({ summary: 'Activate/deactivate independent teacher' })
  setIndependentTeacherStatus(@Param('id') id: string, @Body() dto: StatusDto) {
    return this.adminService.setIndependentTeacherStatus(id, dto);
  }

  @Get('independent-teachers/:id/modules')
  @ApiOperation({ summary: 'Get enabled modules for an independent teacher' })
  getTeacherModules(@Param('id') id: string) {
    return this.adminService.getTeacherModules(id);
  }

  @Put('independent-teachers/:id/modules')
  @ApiOperation({ summary: 'Update enabled modules for an independent teacher' })
  updateTeacherModules(
    @Param('id') id: string,
    @Body() body: { enabledModules: AppModule[] },
  ) {
    return this.adminService.updateTeacherModules(id, body.enabledModules);
  }

  @Delete('reset-database')
  @ApiOperation({ summary: 'Reset all tables — dev only, keeps Super Admin' })
  resetDatabase(@CurrentUser() user: User) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Production-da icazə yoxdur');
    }
    return this.adminService.resetDatabase(user.id);
  }
}
