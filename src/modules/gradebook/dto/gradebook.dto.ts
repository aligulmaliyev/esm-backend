import { IsInt, Min, Max, IsString, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateWeightsDto {
  @ApiProperty({ example: 40, description: 'Exam weight (0-100)' })
  @IsInt()
  @Min(0)
  @Max(100)
  exam!: number;

  @ApiProperty({ example: 40, description: 'Homework weight (0-100)' })
  @IsInt()
  @Min(0)
  @Max(100)
  homework!: number;

  @ApiProperty({ example: 20, description: 'Attendance weight (0-100)' })
  @IsInt()
  @Min(0)
  @Max(100)
  attendance!: number;
}

export class OverrideScoreDto {
  @ApiProperty()
  @IsString()
  studentId!: string;

  @ApiProperty()
  @IsString()
  assessmentId!: string;

  @ApiPropertyOptional({ nullable: true, description: 'null removes override' })
  @IsOptional()
  score!: number | null;
}
