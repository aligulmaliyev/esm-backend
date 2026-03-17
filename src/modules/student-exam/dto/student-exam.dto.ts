import { IsString, IsBoolean, IsOptional, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SaveAnswerDto {
  @ApiProperty({
    description: 'ExamQuestion ID (not question bank question ID)',
  })
  @IsString()
  questionId!: string;

  @ApiProperty({
    description: 'Student answer payload (varies by question type)',
  })
  @IsObject()
  answer!: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Whether the student flagged this question for review',
  })
  @IsOptional()
  @IsBoolean()
  isFlagged?: boolean;
}
