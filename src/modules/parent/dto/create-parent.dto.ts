import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateParentDto {
  @ApiProperty({ example: 'Rauf', description: 'First name in Azerbaijani' })
  @IsString()
  firstName!: string;

  @ApiProperty({ example: 'Həsənov', description: 'Last name' })
  @IsString()
  lastName!: string;

  @ApiProperty({ example: 'parent@example.com', description: 'Email address' })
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
    example: 'parent123',
    description: 'Initial password (min 6 chars)',
  })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional({
    example: ['uuid-student-1'],
    description: 'Student IDs to link as children',
  })
  @IsOptional()
  childrenIds?: string[];
}
