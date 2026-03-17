import { IsString, IsOptional, IsInt, Min, Max, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class GenerateReportsDto {
  @ApiProperty({ example: 'class-uuid' })
  @IsString()
  classId!: string;

  @ApiProperty({ example: 2, description: '1-12' })
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ApiProperty({ example: 2026 })
  @IsInt()
  @Min(2020)
  year!: number;
}

export class UpdateReportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teacherComment?: string;

  @ApiPropertyOptional({ enum: ['draft', 'sent'] })
  @IsOptional()
  @IsIn(['draft', 'sent'])
  status?: string;
}

export class SendAllDto {
  @ApiProperty()
  @IsString()
  classId!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ApiProperty()
  @IsInt()
  @Min(2020)
  year!: number;
}
