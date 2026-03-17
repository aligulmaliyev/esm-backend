import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Difficulty, QuestionType } from '../../../shared/types/enums';

export class CreateQuestionDto {
  @ApiPropertyOptional({
    example: 'uuid-bank-id',
    description: 'Question bank ID (null for standalone)',
  })
  @IsOptional()
  @IsString()
  questionBankId?: string | null;

  @ApiProperty({
    enum: QuestionType,
    example: QuestionType.MCQ,
    description: 'Question type',
  })
  @IsEnum(QuestionType)
  type!: QuestionType;

  @ApiProperty({
    enum: Difficulty,
    example: Difficulty.MEDIUM,
    description: 'Difficulty level',
  })
  @IsEnum(Difficulty)
  difficulty!: Difficulty;

  @ApiProperty({
    example: 'x² + 5x + 6 = 0 tənliyinin kökləri hansılardır?',
    description: 'Question text',
  })
  @IsString()
  text!: string;

  @ApiPropertyOptional({ example: 10, description: 'Points for this question' })
  @IsOptional()
  @IsNumber()
  points?: number;

  @ApiPropertyOptional({
    description: 'Answer options (for MCQ, multi-select, etc.)',
  })
  @IsOptional()
  @IsArray()
  options?: Array<{ id: string; text: string; isCorrect?: boolean }>;

  @ApiPropertyOptional({
    description: 'Correct answer structure (varies by question type)',
  })
  @IsOptional()
  @IsObject()
  correctAnswer?: Record<string, unknown>;

  @ApiPropertyOptional({
    example: 'Discriminant formulundan istifadə edin.',
    description: 'Explanation shown after submission',
  })
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional({
    example: 'Amilləmə metodunu sınayın.',
    description: 'Hint shown during exam',
  })
  @IsOptional()
  @IsString()
  hint?: string;

  @ApiPropertyOptional({
    example: ['algebra', 'quadratic'],
    description: 'Tags for organization',
  })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({ example: 'Riyaziyyat', description: 'Subject' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({
    example: 'Kvadrat tənliklər',
    description: 'Topic within subject',
  })
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional({
    example: 'Dərslik s.45',
    description: 'Source reference',
  })
  @IsOptional()
  @IsString()
  source?: string;
}

export class UpdateQuestionDto {
  @ApiPropertyOptional({ example: 'uuid-bank-id' })
  @IsOptional()
  @IsString()
  questionBankId?: string | null;

  @ApiPropertyOptional({ enum: QuestionType, example: QuestionType.MCQ })
  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @ApiPropertyOptional({ enum: Difficulty, example: Difficulty.HARD })
  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @ApiPropertyOptional({ example: 'Yenilənmiş sual mətni' })
  @IsOptional()
  @IsString()
  text?: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsNumber()
  points?: number;

  @ApiPropertyOptional({ description: 'Updated answer options' })
  @IsOptional()
  @IsArray()
  options?: Array<{ id: string; text: string; isCorrect?: boolean }>;

  @ApiPropertyOptional({ description: 'Updated correct answer' })
  @IsOptional()
  @IsObject()
  correctAnswer?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'Düzgün izah.' })
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional({ example: 'İpucu mətni.' })
  @IsOptional()
  @IsString()
  hint?: string;

  @ApiPropertyOptional({ example: ['algebra'] })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({ example: 'Fizika' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({ example: 'Kinetik enerji' })
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional({ example: 'Dərslik s.67' })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional({ example: true, description: 'Mark as favorite' })
  @IsOptional()
  @IsBoolean()
  isFavorite?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the question is active',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QuestionFilterDto {
  @ApiPropertyOptional({ example: 'uuid-bank-id' })
  @IsOptional()
  @IsString()
  bankId?: string;

  @ApiPropertyOptional({ enum: QuestionType, example: QuestionType.MCQ })
  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @ApiPropertyOptional({ enum: Difficulty, example: Difficulty.MEDIUM })
  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @ApiPropertyOptional({ example: 'Algebra' })
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional({ example: 'x²' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Filter favorite questions only',
  })
  @IsOptional()
  @Transform(
    ({ value }: { value: unknown }) => value === 'true' || value === true,
  )
  @IsBoolean()
  favorites?: boolean;

  @ApiPropertyOptional({
    example: false,
    description: 'Filter questions not in any bank',
  })
  @IsOptional()
  @Transform(
    ({ value }: { value: unknown }) => value === 'true' || value === true,
  )
  @IsBoolean()
  standalone?: boolean;

  @ApiPropertyOptional({ example: 'active' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  perPage?: number;
}

export class BulkActionDto {
  @ApiProperty({
    example: ['uuid-q-1', 'uuid-q-2'],
    description: 'Question IDs to act on',
  })
  @IsArray()
  ids!: string[];

  @ApiProperty({
    example: 'delete',
    description:
      'Action: delete | move | tag | difficulty | favorite | activate | deactivate',
  })
  @IsString()
  action!: string;

  @ApiPropertyOptional({
    example: 'uuid-bank-id',
    description: 'Target bank ID for "move" action',
  })
  @IsOptional()
  @IsString()
  targetBankId?: string;

  @ApiPropertyOptional({
    example: ['algebra'],
    description: 'Tags to add for "tag" action',
  })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({
    example: 'HARD',
    description: 'Difficulty level for "difficulty" action',
  })
  @IsOptional()
  @IsString()
  difficulty?: string;
}

export class BulkDuplicateDto {
  @ApiProperty({
    example: ['uuid-q-1', 'uuid-q-2'],
    description: 'Question IDs to duplicate',
  })
  @IsArray()
  ids!: string[];

  @ApiPropertyOptional({
    example: 'uuid-bank-id',
    description: 'Target bank to duplicate into',
  })
  @IsOptional()
  @IsString()
  targetBankId?: string;
}

export class RandomQuestionsDto {
  @ApiProperty({
    example: 10,
    description: 'Number of random questions to select',
  })
  @IsNumber()
  count!: number;

  @ApiPropertyOptional({ description: 'Question bank sources to pull from' })
  @IsOptional()
  sources?: Array<{ bankId?: string }>;

  @ApiPropertyOptional({
    description: 'Filters to apply when selecting questions',
  })
  @IsOptional()
  filters?: {
    type?: QuestionType;
    difficulty?: Difficulty;
  };
}
