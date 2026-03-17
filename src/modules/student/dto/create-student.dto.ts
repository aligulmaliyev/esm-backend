import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateStudentDto {
  @ApiProperty({ example: 'Əli', description: 'First name in Azerbaijani' })
  @IsString()
  firstName!: string;

  @ApiProperty({ example: 'Həsənov', description: 'Last name' })
  @IsString()
  lastName!: string;

  @ApiProperty({ example: 'student@example.com', description: 'Email address' })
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
    example: 'password123',
    description: 'Initial password (min 6 chars)',
  })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional({
    example: 'uuid-class-id',
    description: 'Class ID to assign student to',
  })
  @IsOptional()
  @IsString()
  classId?: string;

  @ApiPropertyOptional({
    example: 'uuid-parent-id',
    description: 'Parent ID to bind to this student on creation',
  })
  @IsOptional()
  @IsString()
  parentId?: string;
}
