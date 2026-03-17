import {
  IsString,
  IsOptional,
  IsNumber,
  IsArray,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class ScheduleEntryDto {
  @ApiProperty({
    example: 1,
    description: 'Day of week (0=Sunday, 1=Monday, ..., 6=Saturday)',
  })
  @IsNumber()
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00', description: 'Start time (HH:mm)' })
  @IsString()
  startTime!: string;

  @ApiProperty({ example: '10:30', description: 'End time (HH:mm)' })
  @IsString()
  endTime!: string;

  @ApiPropertyOptional({ example: '101-A', description: 'Room number or name' })
  @IsOptional()
  @IsString()
  room?: string;
}

export class CreateClassDto {
  @ApiProperty({ example: 'Riyaziyyat 9A', description: 'Class name' })
  @IsString()
  name!: string;

  @ApiProperty({
    example: 'Riyaziyyat',
    description: 'Subject taught in this class',
  })
  @IsString()
  subject!: string;

  @ApiPropertyOptional({ example: '2024-2025', description: 'Academic year' })
  @IsOptional()
  @IsString()
  academicYear?: string;

  @ApiPropertyOptional({
    example: 15,
    description: 'Maximum number of students (1-100)',
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  capacity?: number;

  @ApiPropertyOptional({
    example: '#0078d4',
    description: 'Color for calendar display',
  })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional({
    example: 'Advanced mathematics for 9th graders',
    description: 'Class description',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    example: 'uuid-of-teacher',
    description: 'Teacher ID (for course admin use)',
  })
  @IsOptional()
  @IsString()
  teacherId?: string;

  @ApiPropertyOptional({
    type: [ScheduleEntryDto],
    description: 'Weekly schedule entries',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScheduleEntryDto)
  scheduleSlots?: ScheduleEntryDto[];
}
