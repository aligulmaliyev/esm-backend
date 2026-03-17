import {
  IsString,
  IsOptional,
  IsArray,
  IsInt,
  Min,
  IsIn,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSectionDto {
  @ApiProperty({ example: 'Xətti tənliklər' })
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topics?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  objectives?: string;

  @ApiPropertyOptional({ enum: ['completed', 'current', 'upcoming'] })
  @IsOptional()
  @IsIn(['completed', 'current', 'upcoming'])
  status?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedMaterialIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  linkedMaterialTitles?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedExamId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedExamTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedHomeworkId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  linkedHomeworkTitle?: string;
}

export class UpdateSectionDto extends CreateSectionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  order?: number;

  // Frontend sends the full entity — these fields are accepted and ignored.
  @IsOptional()
  id?: string;

  @IsOptional()
  classId?: string;

  @IsOptional()
  createdAt?: unknown;

  @IsOptional()
  updatedAt?: unknown;
}

export class ReorderSectionsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}
