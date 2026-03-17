import { IsString, IsOptional, IsNumber, IsArray } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSlotDto {
  @IsString()
  date!: string;

  @IsString()
  startTime!: string;

  @IsString()
  endTime!: string;
}

export class GenerateSlotsDto {
  @IsString()
  date!: string;

  @IsString()
  startTime!: string;

  @IsString()
  endTime!: string;

  @IsNumber()
  intervalMinutes!: number;
}

export class CreateBulkSlotsDto {
  @IsArray()
  dates!: string[];

  @IsString()
  rangeStart!: string;

  @IsString()
  rangeEnd!: string;

  @IsNumber()
  duration!: number;

  @IsOptional()
  @IsNumber()
  breakTime?: number;

  @IsOptional()
  @IsString()
  location?: string;
}

export class BookSlotDto {
  @IsString()
  childId!: string;

  @IsString()
  childName!: string;

  @IsOptional()
  @IsString()
  childClass?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CancelSlotDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CompleteSlotDto {
  @IsOptional()
  @IsString()
  teacherNotes?: string;
}

export class SlotFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teacherId?: string;
}
