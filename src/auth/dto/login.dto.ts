import { IsEmail, IsString, MinLength, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    example: 'teacher@example.com',
    description: 'User email address',
  })
  @IsEmail({}, { message: 'Düzgün email daxil edin' })
  email!: string;

  @ApiProperty({
    example: 'teacher123',
    description: 'User password (min 6 chars)',
  })
  @IsString()
  @MinLength(6, { message: 'Şifrə minimum 6 simvol olmalıdır' })
  password!: string;

  @ApiPropertyOptional({
    example: 'Mozilla/5.0 Chrome/120',
    description: 'Device info for session tracking',
  })
  @IsOptional()
  @IsString()
  deviceInfo?: string;
}
