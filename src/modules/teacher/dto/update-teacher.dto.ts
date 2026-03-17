import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateTeacherDto {
  @ApiPropertyOptional({ example: 'Aysel', description: 'First name' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Əliyeva', description: 'Last name' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional({
    example: '+994501234567',
    description: 'Phone number',
  })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: ['Fizika', 'Kimya'], description: 'Subjects' })
  @IsOptional()
  subjects?: string[];

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the account is active',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
