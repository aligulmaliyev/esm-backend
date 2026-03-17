import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { TimetableService } from './timetable.service';
import {
  CreateTimetableEntryDto,
  CancelLessonDto,
  RescheduleLessonDto,
  CreateMakeUpOptionsDto,
  VoteMakeUpDto,
  TimetableFilterDto,
} from './dto/timetable.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserResponse } from '../../shared/types/auth.types';

@ApiTags('Timetable')
@ApiBearerAuth('JWT')
@Controller('timetable')
export class TimetableController {
  constructor(private readonly timetableService: TimetableService) {}

  // ── Static routes FIRST (before :id) ─────────────────────────────────────────

  @Get('cancellations')
  @ApiOperation({ summary: 'Get all lesson cancellations' })
  @ApiQuery({ name: 'classId', required: false })
  getCancellations(
    @CurrentUser() user: UserResponse,
    @Query('classId') classId?: string,
  ) {
    return this.timetableService.getCancellations(user, classId);
  }

  @Get('conflicts')
  @ApiOperation({ summary: 'Check for scheduling conflicts' })
  checkConflicts(
    @CurrentUser() user: UserResponse,
    @Query() filter: TimetableFilterDto,
  ) {
    return this.timetableService.checkConflicts(user, filter);
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Get monthly timetable statistics' })
  @ApiQuery({ name: 'month', required: false, example: '2026-03' })
  getStatistics(
    @CurrentUser() user: UserResponse,
    @Query('month') month: string,
  ) {
    return this.timetableService.getStatistics(user, month ?? '');
  }

  @Post('makeup')
  @ApiOperation({ summary: 'Create make-up lesson options' })
  createMakeUpOptions(@Body() dto: CreateMakeUpOptionsDto) {
    return this.timetableService.createMakeUpOptions(dto);
  }

  @Post('makeup/:id/vote')
  @ApiOperation({ summary: 'Vote on a make-up option' })
  voteOnMakeUp(
    @Param('id') id: string,
    @Body() dto: VoteMakeUpDto,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.voteOnMakeUp(id, user.id, dto.vote);
  }

  @Post('makeup/:id/confirm')
  @ApiOperation({ summary: 'Confirm a make-up option' })
  confirmMakeUp(@Param('id') id: string) {
    return this.timetableService.confirmMakeUp(id);
  }

  // ── Main list/create ──────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'Get all timetable entries (role-filtered)' })
  findAll(
    @CurrentUser() user: UserResponse,
    @Query() filter: TimetableFilterDto,
  ) {
    return this.timetableService.findAll(user, filter);
  }

  @Post('entries')
  @ApiOperation({ summary: 'Create a timetable entry' })
  create(
    @Body() dto: CreateTimetableEntryDto,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.create(dto, user);
  }

  // ── Dynamic routes with :id ──────────────────────────────────────────────────

  @Get('entries/:id')
  @ApiOperation({ summary: 'Get a single timetable entry' })
  findOne(@Param('id') id: string) {
    return this.timetableService.findOne(id);
  }

  @Put('entries/:id')
  @ApiOperation({ summary: 'Update a timetable entry' })
  update(
    @Param('id') id: string,
    @Body() dto: Partial<CreateTimetableEntryDto>,
  ) {
    return this.timetableService.update(id, dto);
  }

  @Delete('entries/:id')
  @ApiOperation({ summary: 'Delete (soft) a timetable entry' })
  remove(@Param('id') id: string) {
    return this.timetableService.remove(id);
  }

  @Post('entries/:id/cancel')
  @ApiOperation({ summary: 'Cancel a single occurrence (simple)' })
  @ApiQuery({ name: 'date', required: true, example: '2026-03-12' })
  cancelSimple(
    @Param('id') id: string,
    @Query('date') date: string,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.cancelSimple(id, date, user);
  }

  @Post('entries/:id/cancel-lesson')
  @ApiOperation({ summary: 'Cancel a lesson with full details' })
  cancelLesson(
    @Param('id') id: string,
    @Body() dto: CancelLessonDto,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.cancelLesson(id, dto, user);
  }

  @Post('entries/:id/reschedule')
  @ApiOperation({ summary: 'Reschedule a lesson' })
  reschedule(
    @Param('id') id: string,
    @Body() dto: RescheduleLessonDto,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.reschedule(id, dto, user);
  }
}
