import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RetryType } from '../../../shared/types/enums';

export class ExamQuestionItemDto {
  @ApiProperty({ example: 'uuid-question-id' })
  @IsString()
  questionId!: string;

  @ApiProperty({ example: 0 })
  @IsNumber()
  order!: number;

  @ApiProperty({ example: 10 })
  @IsNumber()
  points!: number;
}

export class CreateExamDto {
  @ApiProperty({
    example: 'Riyaziyyat Final İmtahanı',
    description: 'Exam title',
  })
  @IsString()
  title!: string;

  @ApiPropertyOptional({
    example: 'Yekun imtahan — bütün mövzular',
    description: 'Exam description',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    example: 'uuid-bank-id',
    description: 'Question bank ID to pull questions from',
  })
  @IsOptional()
  @IsString()
  bankId?: string;

  @ApiPropertyOptional({ example: 60, description: 'Duration in minutes' })
  @IsOptional()
  @IsNumber()
  duration?: number;

  @ApiPropertyOptional({
    example: 60,
    description: 'Passing score percentage (0-100)',
  })
  @IsOptional()
  @IsNumber()
  passingScore?: number;

  @ApiPropertyOptional({ example: true, description: 'Shuffle question order' })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Shuffle answer options' })
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Allow students to go back to previous questions',
  })
  @IsOptional()
  @IsBoolean()
  allowBackNavigation?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Show results to students after submission',
  })
  @IsOptional()
  @IsBoolean()
  showResults?: boolean;

  @ApiPropertyOptional({
    example: false,
    description: 'Show correct answers in results',
  })
  @IsOptional()
  @IsBoolean()
  showCorrectAnswers?: boolean;

  @ApiPropertyOptional({
    example: 1,
    description: 'Maximum number of attempts allowed',
  })
  @IsOptional()
  @IsNumber()
  maxAttempts?: number;

  @ApiPropertyOptional({
    example: false,
    description: 'Enable adaptive difficulty mode',
  })
  @IsOptional()
  @IsBoolean()
  adaptiveMode?: boolean;

  @ApiPropertyOptional({ description: 'Proctor system configuration' })
  @IsOptional()
  proctorConfig?: Record<string, unknown>;

  @ApiPropertyOptional({
    example: ['uuid-q-1', 'uuid-q-2'],
    description: 'Question IDs to include',
  })
  @IsOptional()
  @IsArray()
  questionIds?: string[];

  @ApiPropertyOptional({
    type: [ExamQuestionItemDto],
    description: 'Questions with custom points and order. Overrides questionIds when provided.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamQuestionItemDto)
  questions?: ExamQuestionItemDto[];
}

export class UpdateExamDto {
  @ApiPropertyOptional({
    example: 'Riyaziyyat Final İmtahanı',
    description: 'Exam title',
  })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({
    example: 'Yekun imtahan',
    description: 'Exam description',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 90, description: 'Duration in minutes' })
  @IsOptional()
  @IsNumber()
  duration?: number;

  @ApiPropertyOptional({ example: 70, description: 'Passing score percentage' })
  @IsOptional()
  @IsNumber()
  passingScore?: number;

  @ApiPropertyOptional({ example: 'uuid-bank-1', description: 'Question bank ID' })
  @IsOptional()
  @IsString()
  bankId?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  allowBackNavigation?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  showResults?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  showCorrectAnswers?: boolean;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  maxAttempts?: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  adaptiveMode?: boolean;

  @ApiPropertyOptional({ description: 'Proctor system configuration' })
  @IsOptional()
  proctorConfig?: Record<string, unknown>;

  @ApiPropertyOptional({ example: ['uuid-q-1'] })
  @IsOptional()
  @IsArray()
  questionIds?: string[];

  @ApiPropertyOptional({
    type: [ExamQuestionItemDto],
    description: 'Questions with custom points and order. Overrides questionIds when provided.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamQuestionItemDto)
  questions?: ExamQuestionItemDto[];
}

export class UpdateExamSettingsDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  allowBackNavigation?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  showResults?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  showCorrectAnswers?: boolean;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  maxAttempts?: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  adaptiveMode?: boolean;

  @ApiPropertyOptional({ description: 'Proctor system configuration' })
  @IsOptional()
  proctorConfig?: Record<string, unknown>;
}

export class ExamFilterDto {
  @ApiPropertyOptional({ example: 'Riyaziyyat' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 'PUBLISHED' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ example: 'uuid-teacher-id' })
  @IsOptional()
  @IsString()
  teacherId?: string;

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

export class AssignExamDto {
  @ApiProperty({
    example: 'class',
    description: 'Target type: "class", "student", "classes", "students"',
  })
  @IsString()
  targetType!: string;

  @ApiPropertyOptional({ example: 'uuid-class-id' })
  @IsOptional()
  @IsString()
  classId?: string;

  @ApiPropertyOptional({ example: 'uuid-student-id' })
  @IsOptional()
  @IsString()
  studentId?: string;

  @ApiPropertyOptional({ example: ['uuid-class-1', 'uuid-class-2'] })
  @IsOptional()
  @IsArray()
  classIds?: string[];

  @ApiPropertyOptional({ example: ['uuid-student-1', 'uuid-student-2'] })
  @IsOptional()
  @IsArray()
  studentIds?: string[];

  @ApiProperty({
    example: '2026-04-01T09:00:00Z',
    description: 'Exam availability start date (ISO 8601)',
  })
  @IsString()
  startDate!: string;

  @ApiProperty({
    example: '2026-04-01T11:00:00Z',
    description: 'Exam availability end date (ISO 8601)',
  })
  @IsString()
  endDate!: string;

  @ApiPropertyOptional({
    example: false,
    description: 'If true, upsert existing assignment (update dates). If false (default), returns 409 when duplicate found.',
  })
  @IsOptional()
  @IsBoolean()
  reassign?: boolean;
}

export class PerQuestionGradeDto {
  @IsString()
  questionId!: string;

  @IsNumber()
  earned!: number;

  @IsOptional()
  @IsBoolean()
  isManualOverride?: boolean;

  @IsOptional()
  @IsString()
  modelAnswer?: string;

  @IsOptional()
  @IsString()
  feedback?: string;
}

export class GradeDto {
  @ApiPropertyOptional({ example: 85, description: 'Overall score (0-100)' })
  @IsOptional()
  @IsNumber()
  score?: number;

  @ApiPropertyOptional({
    example: 'Yaxşı iş, lakin izah hissəsi zəifdir.',
    description: 'Teacher feedback',
  })
  @IsOptional()
  @IsString()
  feedback?: string;

  @ApiPropertyOptional({
    description: 'Per-question grades for essay/short-answer questions',
  })
  @IsOptional()
  answers?: Array<{ questionId: string; score: number; feedback?: string }>;

  @ApiPropertyOptional({
    example: '46005c20-a0b7-4fe9-b910-9402d70b3d22',
    description: 'Specific attempt ID to grade. If omitted, grades the most recent attempt.',
  })
  @IsOptional()
  @IsString()
  attemptId?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'If true, marks this attempt as the canonical best attempt for display.',
  })
  @IsOptional()
  @IsBoolean()
  markAsBest?: boolean;

  @ApiPropertyOptional({ description: 'Per-question earned points' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PerQuestionGradeDto)
  perQuestion?: PerQuestionGradeDto[];
}

export class GrantRetryDto {
  @ApiProperty({
    example: ['uuid-student-1', 'uuid-student-2'],
    description: 'Student IDs to grant retry to',
  })
  @IsArray()
  studentIds!: string[];

  @ApiProperty({
    enum: RetryType,
    example: RetryType.SAME_VERSION,
    description: 'Retry type',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(['SAME_VERSION', 'NEW_VERSION'])
  retryType!: string;

  @ApiPropertyOptional({
    example: 'keep',
    description: 'What to do with previous result: "keep" or "delete"',
  })
  @IsOptional()
  @IsString()
  previousResultAction?: string;

  @ApiPropertyOptional({
    example: 'internet_issue',
    description: 'Reason for granting retry',
  })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    example: 45,
    description: 'Custom time limit in minutes (overrides exam default)',
  })
  @IsOptional()
  @IsNumber()
  customTimeLimit?: number;

  @ApiProperty({
    example: '2026-04-15T23:59:59Z',
    description: 'Retry must be used before this date',
  })
  @IsString()
  deadline!: string;

  @ApiPropertyOptional({
    example: 'İnternet bağlantısı kəsildi',
    description: 'Additional reason text',
  })
  @IsOptional()
  @IsString()
  reasonText?: string;

  @ApiPropertyOptional({
    example: 'Tələbənin internet problemi var idi.',
    description: 'Teacher note',
  })
  @IsOptional()
  @IsString()
  teacherNote?: string;

  @ApiPropertyOptional({
    example: 'Tələbənin internet problemi var idi.',
    description: 'Teacher note (deprecated alias)',
  })
  @IsOptional()
  @IsString()
  note?: string;
}
