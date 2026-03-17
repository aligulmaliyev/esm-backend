import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { MessageService } from './message.service';
import { CreateConversationDto } from './dto/message.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { User } from '../../users/user.entity';

@ApiTags('Messages')
@ApiBearerAuth('JWT')
@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessageController {
  constructor(private messageService: MessageService) {}

  // ── Contacts ─────────────────────────────────────────────────────────────────

  @Get('contacts')
  @ApiOperation({ summary: 'Get contacts the current user can message' })
  getContacts(@CurrentUser() user: User, @Query('search') search?: string) {
    return this.messageService.getContacts(user, search);
  }

  // ── Conversations ─────────────────────────────────────────────────────────────

  @Get('conversations')
  @ApiOperation({ summary: 'Get all conversations for current user' })
  getConversations(@CurrentUser() user: User) {
    return this.messageService.getConversations(user);
  }

  @Post('conversations')
  @ApiOperation({ summary: 'Create a new conversation' })
  createConversation(
    @Body() dto: CreateConversationDto,
    @CurrentUser() user: User,
  ) {
    return this.messageService.createConversation(dto, user);
  }

  @Get('conversations/:id')
  @ApiOperation({ summary: 'Get conversation detail' })
  getConversation(@Param('id') id: string, @CurrentUser() user: User) {
    return this.messageService.getConversation(id, user);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'Get messages in conversation (paginated)' })
  getMessages(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.messageService.getMessages(
      id,
      user,
      Number(page) || 1,
      Number(limit) || 50,
    );
  }

  @Get('conversations/:id/files')
  @ApiOperation({ summary: 'Get files shared in conversation' })
  getFiles(@Param('id') id: string) {
    return this.messageService.getFiles(id);
  }

  // ── Message actions ───────────────────────────────────────────────────────────

  @Patch(':id/pin')
  @ApiOperation({ summary: 'Toggle pin on a message' })
  togglePin(@Param('id') id: string) {
    return this.messageService.togglePinMessage(id);
  }
}
