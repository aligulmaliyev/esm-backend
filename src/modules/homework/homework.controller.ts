import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { HomeworkService } from './homework.service';
import {
  CreateHomeworkDto,
  GradeSubmissionDto,
  HomeworkFilterDto,
  AssignHomeworkDto,
} from './dto/homework.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

@ApiTags('Homework')
@ApiBearerAuth('JWT')
@Controller('homework')
@UseGuards(JwtAuthGuard)
export class HomeworkController {
  constructor(private homeworkService: HomeworkService) {}

  @Get()
  @ApiOperation({ summary: 'List homework (filtered by role)' })
  findAll(@CurrentUser() user: User, @Query() filter: HomeworkFilterDto) {
    return this.homeworkService.findAll(user, filter);
  }

  @Post()
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Create homework template' })
  create(@Body() dto: CreateHomeworkDto, @CurrentUser() user: User) {
    return this.homeworkService.create(dto, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get homework by ID' })
  @ApiResponse({ status: 404, description: 'Not found' })
  findOne(@Param('id') id: string) {
    return this.homeworkService.findOne(id);
  }

  @Put(':id')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Update homework' })
  update(@Param('id') id: string, @Body() dto: Partial<CreateHomeworkDto>) {
    return this.homeworkService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Delete homework' })
  remove(@Param('id') id: string) {
    return this.homeworkService.remove(id);
  }

  @Get(':id/assignments')
  @ApiOperation({ summary: 'List all assignments for a homework' })
  getAssignments(@Param('id') id: string) {
    return this.homeworkService.getAssignments(id);
  }

  @Post(':id/assign')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Create a new assignment (with dates and targets)' })
  assign(
    @Param('id') id: string,
    @Body() dto: AssignHomeworkDto,
    @CurrentUser() user: User,
  ) {
    return this.homeworkService.assign(id, dto, user);
  }

  @Post(':id/duplicate')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Duplicate a homework template' })
  duplicate(@Param('id') id: string, @CurrentUser() user: User) {
    return this.homeworkService.duplicate(id, user);
  }

  @Get(':id/submissions')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Get all submissions for a homework' })
  getSubmissions(@Param('id') id: string) {
    return this.homeworkService.getSubmissions(id);
  }

  @Post(':id/remind')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Send reminder notifications to students who have not submitted' })
  sendReminder(@Param('id') id: string, @CurrentUser() user: User) {
    return this.homeworkService.sendReminder(id, user);
  }

  @Put(':id/submissions/:subId/grade')
  @Roles(Role.TEACHER, Role.COURSE)
  @ApiOperation({ summary: 'Grade a submission' })
  gradeSubmission(
    @Param('id') homeworkId: string,
    @Param('subId') subId: string,
    @Body() dto: GradeSubmissionDto,
  ) {
    return this.homeworkService.gradeSubmission(homeworkId, subId, dto);
  }
}
