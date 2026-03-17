import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MeetingSlot } from './entities/meeting-slot.entity';
import { Student } from '../student/entities/student.entity';
import { Parent } from '../parent/entities/parent.entity';
import {
  MeetingController,
  ParentMeetingController,
} from './meeting.controller';
import { MeetingService } from './meeting.service';

@Module({
  imports: [TypeOrmModule.forFeature([MeetingSlot, Student, Parent])],
  controllers: [MeetingController, ParentMeetingController],
  providers: [MeetingService],
  exports: [MeetingService],
})
export class MeetingModule {}
