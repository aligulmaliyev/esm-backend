import { PartialType } from '@nestjs/mapped-types';
import { IsOptional, IsEnum } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateClassDto } from './create-class.dto';
import { ClassStatus } from '../../../shared/types/enums';

export class UpdateClassDto extends PartialType(CreateClassDto) {
  @ApiPropertyOptional({
    enum: ClassStatus,
    example: ClassStatus.ACTIVE,
    description: 'Class status',
  })
  @IsOptional()
  @IsEnum(ClassStatus)
  status?: ClassStatus;
}
