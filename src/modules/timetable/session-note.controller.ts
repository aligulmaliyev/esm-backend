import { Controller, Get, Post, Put, Body, Param, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { TimetableService } from './timetable.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserResponse } from '../../shared/types/auth.types';

interface CreateSessionNoteBody {
  timetableEntryId: string;
  classId: string;
  date: string;
  topic: string;
  covered: string;
  homework?: string;
  note?: string;
  isVisibleToParent?: boolean;
}

interface UpdateSessionNoteBody {
  topic?: string;
  covered?: string;
  homework?: string;
  note?: string;
  isVisibleToParent?: boolean;
}

@ApiTags('Session Notes')
@ApiBearerAuth('JWT')
@Controller('session-notes')
export class SessionNoteController {
  constructor(private readonly timetableService: TimetableService) {}

  // Static sub-routes BEFORE :id
  @Get('by-student/:studentId')
  @ApiOperation({
    summary: 'Get session notes visible to parent for a student',
  })
  getByStudent(@Param('studentId') studentId: string) {
    return this.timetableService.getSessionNotesByStudent(studentId);
  }

  @Get()
  @ApiOperation({ summary: 'Get session notes' })
  @ApiQuery({ name: 'timetableEntryId', required: false })
  @ApiQuery({ name: 'classId', required: false })
  getSessionNotes(
    @Query('timetableEntryId') timetableEntryId?: string,
    @Query('classId') classId?: string,
  ) {
    return this.timetableService.getSessionNotes(timetableEntryId, classId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a session note' })
  createSessionNote(
    @Body() dto: CreateSessionNoteBody,
    @CurrentUser() user: UserResponse,
  ) {
    return this.timetableService.createSessionNote(dto, user);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a session note' })
  updateSessionNote(
    @Param('id') id: string,
    @Body() dto: UpdateSessionNoteBody,
  ) {
    return this.timetableService.updateSessionNote(id, dto);
  }
}
