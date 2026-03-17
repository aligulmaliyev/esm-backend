import {
  IsString,
  IsOptional,
  IsNumber,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class CreateConversationDto {
  /** Array of participant user IDs (besides the sender) */
  @IsArray()
  @IsString({ each: true })
  participantIds!: string[];

  /** Legacy single-participant alias — still accepted */
  @IsOptional()
  @IsString()
  participantId?: string;

  /** Initial message text */
  @IsOptional()
  @IsString()
  text?: string;

  /** Backend-native alias for text */
  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsString()
  subject?: string;
}

export class AttachmentDto {
  @IsString() url!: string;
  @IsString() name!: string;
  @IsString() size!: string;
  @IsString() mimeType!: string;
}

export class SendMessageDto {
  @IsString()
  content!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];
}

/** Used by POST /messages/send (frontend-style endpoint) */
export class SendDirectMessageDto {
  @IsString()
  conversationId!: string;

  @IsOptional()
  @IsString()
  senderId?: string; // ignored — taken from JWT

  @IsString()
  text!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];
}

export class MessageFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  limit?: number;
}
