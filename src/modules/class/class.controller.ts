import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { ClassService } from './class.service';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { ClassFilterDto } from './dto/class-filter.dto';
import {
  AddStudentsDto,
  ChangeTeacherDto,
  ScheduleSlotDto,
} from './dto/class-student.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

@ApiTags('Classes')
@ApiBearerAuth('JWT')
@Controller('classes')
export class ClassController {
  constructor(private classService: ClassService) {}

  // ── List & Create ───────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'List all classes (filtered by role)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Riyaziyyat' })
  @ApiQuery({ name: 'status', required: false, example: 'ACTIVE' })
  @ApiQuery({ name: 'subject', required: false, example: 'Riyaziyyat' })
  @ApiQuery({ name: 'teacherId', required: false })
  @ApiResponse({ status: 200, description: 'Paginated list of classes' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: ClassFilterDto) {
    return this.classService.findAll(user, filter);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Create a new class' })
  @ApiBody({ type: CreateClassDto })
  @ApiResponse({ status: 201, description: 'Class created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateClassDto, @CurrentUser() user: User) {
    return this.classService.create(dto, user);
  }

  @Post('migrate-schedule')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Migrate class schedules to timetable entries (one-time)' })
  migrateSchedule() {
    return this.classService.migrateScheduleToTimetable();
  }

  // ── Sub-resource routes (static segments before :id) ───────────────────────

  @Get(':id/available-students')
  @ApiOperation({ summary: 'Get students not yet in this class (for adding)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({ status: 200, description: 'List of available students' })
  getAvailableStudents(
    @Param('id') id: string,
    @Query('search') search: string,
    @CurrentUser() user: User,
  ) {
    return this.classService.getAvailableStudents(id, search, user);
  }

  @Get(':id/homework')
  @ApiOperation({ summary: 'Get homework assigned to this class' })
  @ApiResponse({ status: 200, description: 'List of homework assignments' })
  getHomework(@Param('id') id: string, @CurrentUser() user: User) {
    return this.classService.getHomework(id, user);
  }

  @Get(':id/exams')
  @ApiOperation({
    summary: 'Get exams assigned to this class with attempt stats',
  })
  @ApiResponse({
    status: 200,
    description: 'List of exam assignments with stats',
  })
  getClassExams(@Param('id') id: string, @CurrentUser() user: User) {
    return this.classService.getClassExams(id, user);
  }

  @Post(':id/students')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Add one or multiple students to this class' })
  @ApiBody({ type: AddStudentsDto })
  @ApiResponse({ status: 201, description: 'Students added' })
  addStudents(
    @Param('id') id: string,
    @Body() dto: AddStudentsDto,
    @CurrentUser() user: User,
  ) {
    return this.classService.addStudents(id, dto, user);
  }

  @Delete(':id/students/:studentId')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Remove a student from this class' })
  @ApiResponse({ status: 200, description: 'Student removed' })
  @ApiResponse({ status: 404, description: 'Student not found in class' })
  removeStudent(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: User,
  ) {
    return this.classService.removeStudent(id, studentId, user);
  }

  @Put(':id/schedule')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Replace the weekly schedule for this class' })
  @ApiBody({ type: [ScheduleSlotDto] })
  @ApiResponse({ status: 200, description: 'Schedule updated' })
  updateSchedule(
    @Param('id') id: string,
    @Body() dto: ScheduleSlotDto[],
    @CurrentUser() user: User,
  ) {
    return this.classService.updateSchedule(id, dto, user);
  }

  @Patch(':id/teacher')
  @Roles(Role.SUPER_ADMIN, Role.COURSE)
  @ApiOperation({ summary: 'Change the teacher assigned to this class' })
  @ApiBody({ type: ChangeTeacherDto })
  @ApiResponse({ status: 200, description: 'Teacher changed' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Teacher not found' })
  changeTeacher(
    @Param('id') id: string,
    @Body() dto: ChangeTeacherDto,
    @CurrentUser() user: User,
  ) {
    return this.classService.changeTeacher(id, dto, user);
  }

  // ── Single class CRUD ───────────────────────────────────────────────────────

  @Get(':id')
  @ApiOperation({ summary: 'Get class by ID (includes students list)' })
  @ApiResponse({ status: 200, description: 'Class detail with students' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Class not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.classService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Update a class' })
  @ApiBody({ type: UpdateClassDto })
  @ApiResponse({ status: 200, description: 'Class updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Class not found' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
    @CurrentUser() user: User,
  ) {
    return this.classService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Delete a class' })
  @ApiResponse({ status: 200, description: 'Class deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Class not found' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.classService.remove(id, user);
  }
}
