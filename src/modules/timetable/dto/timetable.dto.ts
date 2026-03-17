import {
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsArray,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTimetableEntryDto {
  @ApiProperty()
  @IsString()
  classId!: string;

  @ApiProperty()
  @IsString()
  className!: string;

  @ApiProperty()
  @IsString()
  subject!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ example: '14:00' })
  @IsString()
  startTime!: string;

  @ApiProperty({ example: '15:30' })
  @IsString()
  endTime!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  room?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isExtra?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date?: string;
}

export class CancelLessonDto {
  @ApiProperty()
  @IsString()
  date!: string;

  @ApiProperty()
  @IsString()
  reasonCategory!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiProperty()
  @IsBoolean()
  notifyStudents!: boolean;

  @ApiProperty()
  @IsBoolean()
  notifyParents!: boolean;

  @ApiProperty()
  @IsBoolean()
  notifyViaEmail!: boolean;

  @ApiProperty()
  @IsBoolean()
  offerMakeUp!: boolean;
}

export class RescheduleLessonDto {
  @ApiProperty()
  @IsString()
  originalDate!: string;

  @ApiProperty()
  @IsString()
  newDate!: string;

  @ApiProperty()
  @IsString()
  newStartTime!: string;

  @ApiProperty()
  @IsString()
  newEndTime!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  newRoom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiProperty()
  @IsBoolean()
  isRecurring!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}

export class CreateMakeUpOptionsDto {
  @ApiProperty()
  @IsString()
  cancellationId!: string;

  @ApiProperty({ type: 'array' })
  @IsArray()
  options!: Array<{
    date: string;
    startTime: string;
    endTime: string;
    room?: string;
  }>;
}

export class VoteMakeUpDto {
  @ApiProperty({ enum: ['yes', 'no'] })
  vote!: 'yes' | 'no';
}

export class TimetableFilterDto {
  @IsOptional()
  @IsString()
  teacherId?: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  room?: string;

  @IsOptional()
  @IsString()
  dayOfWeek?: string;

  @IsOptional()
  @IsString()
  startTime?: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @IsString()
  excludeId?: string;

  @IsOptional()
  @IsString()
  month?: string;

  @IsOptional()
  @IsString()
  childId?: string;
}
