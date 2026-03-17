import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetPasswordDto {
  @ApiProperty({
    example: 'abc123xyz',
    description: 'Password reset token received via email',
  })
  @IsString()
  token!: string;

  @ApiProperty({
    example: 'newPassword123',
    description: 'New password (min 6 chars)',
  })
  @IsString()
  @MinLength(6, { message: 'Şifrə minimum 6 simvol olmalıdır' })
  password!: string;
}
