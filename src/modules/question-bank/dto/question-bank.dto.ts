import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateQuestionBankDto {
  @ApiProperty({
    example: 'Riyaziyyat Sual Bankı',
    description: 'Question bank name',
  })
  @IsString()
  name!: string;

  @ApiPropertyOptional({ example: 'Riyaziyyat', description: 'Subject' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({
    example: 'Riyaziyyat fənni üzrə suallar',
    description: 'Description',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '#0078d4', description: 'Color for display' })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional({
    example: 'Calculator',
    description: 'Lucide icon name',
  })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional({
    example: ['algebra', 'calculus'],
    description: 'Tags for organization',
  })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({
    example: false,
    description: 'Whether to share this bank with other teachers',
  })
  @IsOptional()
  @IsBoolean()
  isShared?: boolean;
}

export class UpdateQuestionBankDto {
  @ApiPropertyOptional({ example: 'Kimya Sual Bankı' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'Kimya' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({ example: 'Yenilənmiş təsvir' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '#107c10' })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional({ example: 'FlaskConical' })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional({ example: ['organic', 'inorganic'] })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isShared?: boolean;
}

export class QuestionBankFilterDto {
  @ApiPropertyOptional({ example: 'Riyaziyyat' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 'Fizika' })
  @IsOptional()
  @IsString()
  subject?: string;
}

export class ImportBankDto {
  @ApiProperty({ description: 'Question bank metadata' })
  bank!: {
    name: string;
    subject?: string;
    description?: string;
    color?: string;
    tags?: string[];
  };

  @ApiPropertyOptional({ description: 'Questions to import' })
  questions?: Array<Record<string, unknown>>;
}
