import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PermissionService } from './permission.service';
import {
  CreatePermissionDto,
  RejectPermissionDto,
  ParentRejectDto,
  CreatePermissionForChildDto,
  PermissionFilterDto,
  TeacherExcuseDto,
} from './dto/permission.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../users/user.entity';

@ApiTags('Permissions')
@ApiBearerAuth('JWT')
@Controller('permissions')
@UseGuards(JwtAuthGuard)
export class PermissionController {
  constructor(private permissionService: PermissionService) {}

  @Get('my')
  @ApiOperation({ summary: 'Get own permission requests (student)' })
  getMyRequests(@CurrentUser() user: User) {
    return this.permissionService.getMyRequests(user);
  }

  @Get('upcoming-lessons')
  @ApiOperation({
    summary: 'Get upcoming lessons for permission picker (student)',
  })
  getUpcomingLessons(@CurrentUser() user: User) {
    return this.permissionService.getUpcomingLessons(user);
  }

  @Get()
  @ApiOperation({ summary: 'Get permission requests for teacher' })
  getForTeacher(
    @CurrentUser() user: User,
    @Query() filter: PermissionFilterDto,
  ) {
    return this.permissionService.getForTeacher(user, filter.classId, filter.status);
  }

  @Post()
  @ApiOperation({ summary: 'Create permission request (student)' })
  create(@Body() dto: CreatePermissionDto, @CurrentUser() user: User) {
    return this.permissionService.create(dto, user);
  }

  @Post('excuse')
  @ApiOperation({ summary: 'Teacher creates an excuse/permission for a student (auto-approved)' })
  teacherExcuse(@Body() dto: TeacherExcuseDto, @CurrentUser() user: User) {
    return this.permissionService.teacherExcuse(dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Cancel/delete a permission request' })
  cancel(@Param('id') id: string, @CurrentUser() user: User) {
    return this.permissionService.cancel(id, user);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve permission request (teacher)' })
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.permissionService.approve(id, user);
  }

  @Patch(':id/reject')
  @ApiOperation({ summary: 'Reject permission request (teacher)' })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectPermissionDto,
    @CurrentUser() user: User,
  ) {
    return this.permissionService.reject(id, dto, user);
  }
}

@ApiTags('Parent Permissions')
@ApiBearerAuth('JWT')
@Controller('parent/permissions')
@UseGuards(JwtAuthGuard)
export class ParentPermissionController {
  constructor(private permissionService: PermissionService) {}

  @Get()
  @ApiOperation({ summary: 'Get permission requests for parent children' })
  getParentRequests(
    @CurrentUser() user: User,
    @Query() filter: PermissionFilterDto,
  ) {
    return this.permissionService.getParentRequests(user, filter.childId, filter.status);
  }

  @Post()
  @ApiOperation({ summary: 'Create permission request for child (parent)' })
  createForChild(
    @Body() dto: CreatePermissionForChildDto,
    @CurrentUser() user: User,
  ) {
    return this.permissionService.createForChild(dto, user);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Parent approves permission request' })
  parentApprove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.permissionService.parentApprove(id, user);
  }

  @Patch(':id/reject')
  @ApiOperation({ summary: 'Parent rejects permission request' })
  parentReject(
    @Param('id') id: string,
    @Body() dto: ParentRejectDto,
    @CurrentUser() user: User,
  ) {
    return this.permissionService.parentReject(id, dto, user);
  }
}
