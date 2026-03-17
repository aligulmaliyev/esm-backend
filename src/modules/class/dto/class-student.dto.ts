import { IsOptional, IsString, IsArray, IsNumber } from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';

export class AddStudentsDto {
  @ApiPropertyOptional({
    example: 'uuid-student-1',
    description: 'Single student ID to add',
  })
  @IsOptional()
  @IsString()
  studentId?: string;

  @ApiPropertyOptional({
    example: ['uuid-student-1', 'uuid-student-2'],
    description: 'Multiple student IDs to add',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];
}

export class ChangeTeacherDto {
  @ApiProperty({
    example: 'uuid-teacher-1',
    description: 'New teacher user ID',
  })
  @IsString()
  teacherId!: string;
}

export class ScheduleSlotDto {
  @ApiProperty({
    example: 1,
    description: 'Day of week (0=Sunday ... 6=Saturday)',
  })
  @IsNumber()
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00' })
  @IsString()
  startTime!: string;

  @ApiProperty({ example: '10:30' })
  @IsString()
  endTime!: string;

  @ApiPropertyOptional({ example: '101-A' })
  @IsOptional()
  @IsString()
  room?: string;
}
