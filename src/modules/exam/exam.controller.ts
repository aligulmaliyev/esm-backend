import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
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
import { ExamService } from './exam.service';
import {
  AssignExamDto,
  CreateExamDto,
  ExamFilterDto,
  GradeDto,
  GrantRetryDto,
  UpdateExamDto,
  UpdateExamSettingsDto,
} from './dto/exam.dto';

@ApiTags('Exams')
@ApiBearerAuth('JWT')
@Controller('exams')
export class ExamController {
  constructor(private service: ExamService) {}

  @Get()
  @ApiOperation({ summary: 'List all exams (filtered by role)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Riyaziyyat imtahanı' })
  @ApiQuery({ name: 'status', required: false, example: 'PUBLISHED' })
  @ApiResponse({ status: 200, description: 'Paginated list of exams' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: ExamFilterDto) {
    return this.service.findAll(user, filter);
  }

  @Get('results/overview')
  @ApiOperation({ summary: 'Get results overview for all exams' })
  @ApiResponse({ status: 200, description: 'Results overview' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getResultsOverview(@CurrentUser() user: User) {
    return this.service.getResultsOverview(user);
  }

  @Post('fix-submitted')
  @Roles(Role.SUPER_ADMIN, Role.TEACHER)
  @ApiOperation({ summary: 'One-time fix: mark SUBMITTED+scored attempts as GRADED' })
  @ApiResponse({ status: 200, description: 'Fixed count returned' })
  fixSubmitted() {
    return this.service.fixSubmittedWithScore();
  }

  @Post('fix-zero-scores')
  @Roles(Role.SUPER_ADMIN, Role.TEACHER)
  @ApiOperation({ summary: 'One-time fix: recalculate score for GRADED attempts with score=0' })
  @ApiResponse({ status: 200, description: 'Fixed count returned' })
  fixZeroScores() {
    return this.service.fixZeroScoreGraded();
  }

  @Get(':id/versions')
  @ApiOperation({ summary: 'Get all versions of an exam' })
  @ApiResponse({ status: 200, description: 'Exam versions list' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getVersions(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getVersions(id, user);
  }

  @Get(':id/assignments')
  @ApiOperation({ summary: 'Get exam assignments (which classes/students)' })
  @ApiResponse({ status: 200, description: 'Exam assignments' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getAssignments(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getAssignments(id, user);
  }

  @Get(':id/results')
  @ApiOperation({ summary: 'Get exam results per student' })
  @ApiResponse({ status: 200, description: 'Exam results' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getResults(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getResults(id, user);
  }

  @Get(':id/proctor-report')
  @ApiOperation({ summary: 'Get proctor integrity report for an exam' })
  @ApiResponse({ status: 200, description: 'Proctor report' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getProctorReport(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getProctorReport(id, user);
  }

  @Get(':id/proctor-report/:studentId')
  @ApiOperation({ summary: 'Get proctor report for a specific student' })
  @ApiResponse({ status: 200, description: 'Student proctor report' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getStudentProctorReport(
    @Param('id') examId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.getStudentProctorReport(examId, studentId, user);
  }

  @Get(':id/retries')
  @ApiOperation({ summary: 'Get retry grants for an exam' })
  @ApiResponse({ status: 200, description: 'Retry grants list' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getRetries(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getRetries(id, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get exam by ID' })
  @ApiResponse({ status: 200, description: 'Exam detail' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Exam not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.findOne(id, user);
  }

  @Post()
  @Roles(Role.TEACHER, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a new exam' })
  @ApiBody({ type: CreateExamDto })
  @ApiResponse({ status: 201, description: 'Exam created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateExamDto, @CurrentUser() user: User) {
    return this.service.create(dto, user);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an exam' })
  @ApiBody({ type: UpdateExamDto })
  @ApiResponse({ status: 200, description: 'Exam updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateExamDto,
    @CurrentUser() user: User,
  ) {
    return this.service.update(id, dto, user);
  }

  @Patch(':id/settings')
  @ApiOperation({ summary: 'Update only settings/proctor config (allowed even when attempts exist)' })
  @ApiBody({ type: UpdateExamSettingsDto })
  @ApiResponse({ status: 200, description: 'Exam settings updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  updateSettings(
    @Param('id') id: string,
    @Body() dto: UpdateExamSettingsDto,
    @CurrentUser() user: User,
  ) {
    return this.service.updateSettings(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an exam' })
  @ApiResponse({ status: 200, description: 'Exam deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.remove(id, user);
  }

  @Patch(':id/publish')
  @ApiOperation({ summary: 'Publish an exam (make it available to students)' })
  @ApiResponse({ status: 200, description: 'Exam published' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  publish(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.publish(id, user);
  }

  @Patch(':id/archive')
  @ApiOperation({ summary: 'Archive an exam' })
  @ApiResponse({ status: 200, description: 'Exam archived' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  archive(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.archive(id, user);
  }

  @Patch(':id/unarchive')
  @ApiOperation({ summary: 'Restore archived exam to draft' })
  @ApiResponse({ status: 200, description: 'Exam restored to draft' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  unarchive(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.unarchive(id, user);
  }

  @Post(':id/new-version')
  @ApiOperation({ summary: 'Create a new version of an exam' })
  @ApiResponse({ status: 201, description: 'New exam version created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  createNewVersion(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.createNewVersion(id, user);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Assign exam to classes or students' })
  @ApiBody({ type: AssignExamDto })
  @ApiResponse({ status: 201, description: 'Exam assigned' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  assign(
    @Param('id') id: string,
    @Body() dto: AssignExamDto,
    @CurrentUser() user: User,
  ) {
    return this.service.assign(id, dto, user);
  }

  @Put(':id/results/:studentId/grade')
  @ApiOperation({
    summary: 'Grade a student exam attempt (for essay/short-answer)',
  })
  @ApiBody({ type: GradeDto })
  @ApiResponse({ status: 200, description: 'Attempt graded' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  gradeAttempt(
    @Param('id') examId: string,
    @Param('studentId') studentId: string,
    @Body() dto: GradeDto,
    @CurrentUser() user: User,
  ) {
    return this.service.gradeAttempt(examId, studentId, dto, user);
  }

  @Post(':id/results/:studentId/regrade')
  @ApiOperation({ summary: 'Re-run auto-grading for a student attempt' })
  @ApiResponse({ status: 200, description: 'Attempt regraded' })
  regradeAttempt(
    @Param('id') examId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.regradeAttempt(examId, studentId, user);
  }

  @Patch(':id/attempts/:attemptId/canonical')
  @HttpCode(200)
  @ApiOperation({ summary: 'Set a specific attempt as canonical (main score) for the student' })
  @ApiResponse({ status: 200, description: '{ data: { success: true } }' })
  setCanonical(
    @Param('id') examId: string,
    @Param('attemptId') attemptId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.setCanonical(examId, attemptId, user);
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Grant retry permission to students' })
  @ApiBody({ type: GrantRetryDto })
  @ApiResponse({ status: 201, description: 'Retry granted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  grantRetry(
    @Param('id') id: string,
    @Body() dto: GrantRetryDto,
    @CurrentUser() user: User,
  ) {
    return this.service.grantRetry(id, dto, user);
  }

  @Post(':id/remind')
  @ApiOperation({ summary: 'Send reminder notifications to students who have not attempted the exam' })
  @ApiResponse({ status: 201, description: 'Reminders sent' })
  sendReminder(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.sendReminder(id, user);
  }

  @Delete(':id/retry/:retryId')
  @ApiOperation({ summary: 'Revoke a retry grant' })
  @ApiResponse({ status: 200, description: 'Retry revoked' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  revokeRetry(
    @Param('id') examId: string,
    @Param('retryId') retryId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.revokeRetry(examId, retryId, user);
  }
}
