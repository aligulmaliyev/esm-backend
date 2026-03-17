import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsArray,
  IsIn,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';

export class CreateHomeworkDto {
  @ApiProperty() @IsString() title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() submissionType?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() attachments?: unknown[];
  @ApiPropertyOptional() @IsOptional() @IsArray() sampleFiles?: unknown[];
  @ApiPropertyOptional() @IsOptional() @IsArray() links?: unknown[];
  @ApiPropertyOptional() @IsOptional() @IsArray() linkedMaterialIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsArray() linkedMaterials?: unknown[];
  @ApiProperty() @IsNumber() @Min(1) maxScore!: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowLate?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() latePenalty?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() difficulty?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isImportant?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoReminder?: boolean;
}

export class GradeSubmissionDto {
  @ApiProperty() @IsNumber() score!: number;
  @ApiProperty() @IsString() feedback!: string;
  @ApiProperty()
  @IsString()
  @IsIn(['CHECKED', 'NEEDS_REVISION', 'COMPLETED'])
  status!: string;
}

export class SubmitHomeworkDto {
  @ApiPropertyOptional() @IsOptional() @IsString() textContent?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() files?: unknown[];
}

export class AssignHomeworkDto {
  @ApiPropertyOptional() @IsOptional() @IsArray() classIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsArray() studentIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsArray() assignmentTargets?: Array<{
    type: 'class' | 'student';
    id: string;
    name?: string;
  }>;
  @ApiProperty() @IsString() assignedDate!: string;
  @ApiProperty() @IsString() dueDate!: string;
}

export class HomeworkFilterDto {
  @IsOptional() @IsString() teacherId?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() classId?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @Type(() => Number) @IsNumber() page?: number;
  @IsOptional() @Type(() => Number) @IsNumber() limit?: number;
  @IsOptional() @Type(() => Number) @IsNumber() perPage?: number;
  @IsOptional()
  @Transform(
    ({ value }: { value: unknown }) => value === 'true' || value === true,
  )
  @IsBoolean()
  isImportant?: boolean;
}
