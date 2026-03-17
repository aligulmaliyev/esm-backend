import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';
import { StudentService } from './student.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { StudentFilterDto } from './dto/student-filter.dto';

@ApiTags('Students')
@ApiBearerAuth('JWT')
@Controller('students')
export class StudentController {
  constructor(private studentService: StudentService) {}

  @Get('profile/me')
  @ApiOperation({
    summary:
      'Get logged-in student own profile (class, studentNumber, teacher)',
  })
  @ApiResponse({ status: 200, description: 'Student profile info' })
  getMyProfile(@CurrentUser() user: User) {
    return this.studentService.getMyProfile(user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List all students (filtered by role)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Əli' })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'teacherId', required: false })
  @ApiQuery({ name: 'riskOnly', required: false, example: false })
  @ApiQuery({ name: 'noParent', required: false, example: false })
  @ApiResponse({ status: 200, description: 'Paginated list of students' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: StudentFilterDto) {
    return this.studentService.findAll(user, filter);
  }

  @Get(':id/class-history')
  @ApiOperation({ summary: 'Get student class change history' })
  @ApiResponse({ status: 200, description: 'Student class history' })
  getClassHistory(@Param('id') id: string) {
    return this.studentService.getClassHistory(id);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get student stats by ID' })
  @ApiResponse({ status: 200, description: 'Student stats' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Student not found' })
  getDetailStats(@Param('id') id: string, @CurrentUser() user: User) {
    return this.studentService.getDetailStats(id, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get student by ID' })
  @ApiResponse({ status: 200, description: 'Student detail' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Student not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.studentService.findOne(id, user);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Create a new student account' })
  @ApiBody({ type: CreateStudentDto })
  @ApiResponse({ status: 201, description: 'Student created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateStudentDto, @CurrentUser() user: User) {
    return this.studentService.create(dto, user);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Update a student account' })
  @ApiBody({ type: UpdateStudentDto })
  @ApiResponse({ status: 200, description: 'Student updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Student not found' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() user: User,
  ) {
    return this.studentService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Delete a student account' })
  @ApiResponse({ status: 200, description: 'Student deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Student not found' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.studentService.remove(id, user);
  }
}
