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
import { TeacherService } from './teacher.service';
import { TeacherFilterDto } from './dto/teacher-filter.dto';
import { CreateTeacherDto } from './dto/create-teacher.dto';
import { UpdateTeacherDto } from './dto/update-teacher.dto';

@ApiTags('Teachers')
@ApiBearerAuth('JWT')
@Controller('teachers')
@Roles(Role.SUPER_ADMIN, Role.COURSE)
export class TeacherController {
  constructor(private teacherService: TeacherService) {}

  @Get()
  @ApiOperation({ summary: 'List all teachers (filtered by role)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Aysel' })
  @ApiQuery({ name: 'subject', required: false, example: 'Riyaziyyat' })
  @ApiQuery({ name: 'status', required: false, example: 'active' })
  @ApiResponse({ status: 200, description: 'Paginated list of teachers' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: TeacherFilterDto) {
    return this.teacherService.findAll(user, filter);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get teacher stats by ID' })
  @ApiResponse({ status: 200, description: 'Teacher stats' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Teacher not found' })
  getStats(@Param('id') id: string, @CurrentUser() user: User) {
    return this.teacherService.getStats(id, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get teacher by ID' })
  @ApiResponse({ status: 200, description: 'Teacher detail' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Teacher not found' })
  findOne(@Param('id') id: string) {
    return this.teacherService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new teacher account' })
  @ApiBody({ type: CreateTeacherDto })
  @ApiResponse({ status: 201, description: 'Teacher created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateTeacherDto, @CurrentUser() user: User) {
    return this.teacherService.create(dto, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a teacher account' })
  @ApiBody({ type: UpdateTeacherDto })
  @ApiResponse({ status: 200, description: 'Teacher updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Teacher not found' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTeacherDto,
    @CurrentUser() user: User,
  ) {
    return this.teacherService.update(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a teacher account' })
  @ApiResponse({ status: 200, description: 'Teacher deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Teacher not found' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.teacherService.remove(id, user);
  }
}
