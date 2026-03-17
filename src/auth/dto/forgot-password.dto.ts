import { IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ForgotPasswordDto {
  @ApiProperty({
    example: 'teacher@example.com',
    description: 'Email address to send reset code to',
  })
  @IsEmail({}, { message: 'Düzgün email daxil edin' })
  email!: string;
}
