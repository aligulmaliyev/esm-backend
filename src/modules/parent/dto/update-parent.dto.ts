import { PartialType } from '@nestjs/mapped-types';
import { IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateParentDto } from './create-parent.dto';

export class UpdateParentDto extends PartialType(CreateParentDto) {
  @ApiPropertyOptional({
    example: true,
    description: 'Whether the account is active',
  })
  @IsOptional()
  isActive?: boolean;
}
