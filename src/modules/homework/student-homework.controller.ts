import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { HomeworkService } from './homework.service';
import { SubmitHomeworkDto } from './dto/homework.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

@ApiTags('Student Homework')
@ApiBearerAuth('JWT')
@Controller('student/homework')
@UseGuards(JwtAuthGuard)
export class StudentHomeworkController {
  constructor(private homeworkService: HomeworkService) {}

  @Get()
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: "Get student's homework list" })
  @ApiResponse({
    status: 200,
    description: "Student's homework with submission status",
  })
  getStudentHomework(@CurrentUser() user: User) {
    return this.homeworkService.getStudentHomework(user);
  }

  @Get(':id')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Get a single homework detail for student' })
  @ApiResponse({ status: 200, description: 'Homework detail with submission' })
  getStudentHomeworkById(@Param('id') id: string, @CurrentUser() user: User) {
    return this.homeworkService.getStudentHomeworkById(id, user);
  }

  @Post(':id/submit')
  @Roles(Role.STUDENT)
  @ApiOperation({ summary: 'Submit homework' })
  @ApiResponse({ status: 201, description: 'Submission saved' })
  submitHomework(
    @Param('id') id: string,
    @Body() dto: SubmitHomeworkDto,
    @CurrentUser() user: User,
  ) {
    return this.homeworkService.submitHomework(id, dto, user);
  }
}
