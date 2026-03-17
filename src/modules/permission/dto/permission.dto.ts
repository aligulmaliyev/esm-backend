import { IsString, IsOptional, IsNumber } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePermissionDto {
  @IsString()
  date!: string;

  @IsString()
  type!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  reasonText?: string;

  @IsOptional()
  @IsString()
  additionalNote?: string;

  @IsOptional()
  @IsString()
  timetableEntryId?: string;

  @IsOptional()
  @IsString()
  lessonTime?: string;

  @IsOptional()
  @IsNumber()
  estimatedLateMinutes?: number;
}

export class RejectPermissionDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ParentRejectDto {
  @IsOptional()
  @IsString()
  note?: string;
}

export class CreatePermissionForChildDto {
  @IsString()
  studentId!: string;

  @IsString()
  date!: string;

  @IsString()
  type!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  reasonText?: string;

  @IsOptional()
  @IsString()
  additionalNote?: string;

  @IsOptional()
  @IsString()
  timetableEntryId?: string;

  @IsOptional()
  @IsString()
  lessonTime?: string;

  @IsOptional()
  @IsNumber()
  estimatedLateMinutes?: number;
}

export class TeacherExcuseDto {
  @IsString()
  studentId!: string;

  @IsString()
  classId!: string;

  @IsString()
  date!: string;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  reasonText?: string;

  @IsOptional()
  @IsString()
  lessonTime?: string;

  @IsOptional()
  @IsString()
  type?: string;
}

export class PermissionFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  classId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  childId?: string;
}
