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
import { MeetingService } from './meeting.service';
import {
  CreateBulkSlotsDto,
  BookSlotDto,
  CancelSlotDto,
  CompleteSlotDto,
  SlotFilterDto,
} from './dto/meeting.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../users/user.entity';

@ApiTags('Meetings')
@ApiBearerAuth('JWT')
@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class MeetingController {
  constructor(private meetingService: MeetingService) {}

  @Get('slots')
  @ApiOperation({ summary: 'Get meeting slots (role-filtered)' })
  getSlots(@CurrentUser() user: User, @Query() filter: SlotFilterDto) {
    return this.meetingService.getSlots(user, filter);
  }

  @Post('slots')
  @ApiOperation({ summary: 'Bulk create meeting slots from a time range' })
  createBulkSlots(@Body() dto: CreateBulkSlotsDto, @CurrentUser() user: User) {
    return this.meetingService.createBulkSlots(dto, user);
  }

  @Delete('slots/:id')
  @ApiOperation({ summary: 'Delete a meeting slot' })
  deleteSlot(@Param('id') id: string) {
    return this.meetingService.deleteSlot(id);
  }

  @Post('slots/:id/book')
  @ApiOperation({ summary: 'Book a meeting slot (parent)' })
  bookSlot(
    @Param('id') id: string,
    @Body() dto: BookSlotDto,
    @CurrentUser() user: User,
  ) {
    return this.meetingService.bookSlot(id, dto, user);
  }

  @Post('slots/:id/cancel')
  @ApiOperation({ summary: 'Cancel a meeting slot' })
  cancelSlot(
    @Param('id') id: string,
    @Body() dto: CancelSlotDto,
    @CurrentUser() user: User,
  ) {
    return this.meetingService.cancelSlot(id, dto, user);
  }

  @Patch('slots/:id/complete')
  @ApiOperation({ summary: 'Mark a meeting slot as completed' })
  completeSlot(@Param('id') id: string, @Body() dto: CompleteSlotDto) {
    return this.meetingService.completeSlot(id, dto);
  }
}

@ApiTags('Meetings')
@ApiBearerAuth('JWT')
@Controller('parent/meetings')
@UseGuards(JwtAuthGuard)
export class ParentMeetingController {
  constructor(private meetingService: MeetingService) {}

  @Get()
  @ApiOperation({
    summary: 'Get parent meetings: available slots + own bookings',
  })
  getParentMeetings(@CurrentUser() user: User) {
    return this.meetingService.getParentMeetings(user);
  }
}
