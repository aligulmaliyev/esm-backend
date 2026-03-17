import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTeacherDto {
  @ApiProperty({ example: 'Aysel', description: 'First name in Azerbaijani' })
  @IsString()
  firstName!: string;

  @ApiProperty({ example: 'Əliyeva', description: 'Last name' })
  @IsString()
  lastName!: string;

  @ApiProperty({ example: 'teacher@example.com', description: 'Email address' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({
    example: '+994501234567',
    description: 'Phone number',
  })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({
    example: 'teacher123',
    description: 'Initial password (min 6 chars)',
  })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional({
    example: ['Riyaziyyat', 'Fizika'],
    description: 'Subjects the teacher teaches',
  })
  @IsOptional()
  subjects?: string[];
}
