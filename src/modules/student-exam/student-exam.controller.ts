import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  HttpCode,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../shared/types/enums';
import { User } from '../../users/user.entity';
import { StudentExamService } from './student-exam.service';
import { SaveAnswerDto } from './dto/student-exam.dto';

@ApiTags('Student — Exams')
@ApiBearerAuth('JWT')
@Controller('student/exams')
@Roles(Role.STUDENT)
export class StudentExamController {
  constructor(private readonly service: StudentExamService) {}

  @Get()
  @ApiOperation({
    summary: 'Student exam assignments with status and attempt info',
  })
  @ApiResponse({ status: 200, description: 'List of exam assignments' })
  getAssignments(@CurrentUser() user: User) {
    return this.service.getAssignments(user);
  }

  @Post(':assignmentId/start')
  @ApiOperation({
    summary: 'Start exam attempt — returns questions WITHOUT correctAnswer',
  })
  @ApiResponse({
    status: 200,
    description: 'Attempt session with sanitized questions',
  })
  startAttempt(
    @Param('assignmentId') assignmentId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.startAttempt(assignmentId, user);
  }

  @Get(':attemptId/session')
  @ApiOperation({ summary: 'Resume session — returns sanitized questions for in-progress attempt' })
  @ApiResponse({ status: 200, description: 'Attempt session with sanitized questions' })
  getSession(@Param('attemptId') attemptId: string, @CurrentUser() user: User) {
    return this.service.getSession(attemptId, user);
  }

  @Put(':attemptId/answer')
  @ApiOperation({ summary: 'Save/update a single answer (auto-save)' })
  @ApiResponse({ status: 200, description: '{ saved: true }' })
  saveAnswer(
    @Param('attemptId') attemptId: string,
    @Body() dto: SaveAnswerDto,
    @CurrentUser() user: User,
  ) {
    return this.service.saveAnswer(attemptId, dto, user);
  }

  @Post(':attemptId/submit')
  @ApiOperation({
    summary: 'Submit exam — auto-grades MCQ/TF/Multi/Fill/Order',
  })
  @ApiResponse({
    status: 200,
    description: '{ attemptId, score, totalPoints, passed, status }',
  })
  submitAttempt(
    @Param('attemptId') attemptId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.submitAttempt(attemptId, user);
  }

  @Get(':attemptId/result')
  @ApiOperation({
    summary: 'Get detailed exam result with per-question breakdown',
  })
  @ApiResponse({
    status: 200,
    description: 'Full result including student answers',
  })
  getResult(@Param('attemptId') attemptId: string, @CurrentUser() user: User) {
    return this.service.getResult(attemptId, user);
  }

  @Post(':attemptId/proctor-event')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Log a proctor violation event (fire-and-forget from client)',
  })
  @ApiResponse({ status: 200, description: '{ data: { logged: true } }' })
  logProctorEvent(
    @Param('attemptId') attemptId: string,
    @Body()
    event: {
      type: string;
      message: string;
      timestamp: string;
      severity: string;
      detail?: string;
    },
    @CurrentUser() user: User,
  ) {
    return this.service.logProctorEvent(attemptId, event, user);
  }
}
