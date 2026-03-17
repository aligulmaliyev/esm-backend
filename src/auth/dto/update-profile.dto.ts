import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Aysel' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Əliyeva' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional({ example: '+994501234567' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'https://example.com/avatar.jpg' })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  // ── Teacher fields ─────────────────────────────────────────────────────────
  @ApiPropertyOptional({ example: 'Riyaziyyat müəllimiyəm...' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional({ example: ['Riyaziyyat', 'Fizika'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subjects?: string[];

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  experienceYears?: number;

  // ── Course (organization) fields ───────────────────────────────────────────
  @ApiPropertyOptional({ example: 'Zəka Tədris Mərkəzi' })
  @IsOptional()
  @IsString()
  courseName?: string;

  @ApiPropertyOptional({ example: 'Azərbaycanın aparıcı tədris mərkəzi' })
  @IsOptional()
  @IsString()
  courseDescription?: string;

  @ApiPropertyOptional({ example: 'Bakı, Nərimanov r.' })
  @IsOptional()
  @IsString()
  address?: string;
}
