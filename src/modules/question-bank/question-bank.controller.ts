import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';
import { QuestionBankService } from './question-bank.service';
import {
  CreateQuestionBankDto,
  ImportBankDto,
  QuestionBankFilterDto,
  UpdateQuestionBankDto,
} from './dto/question-bank.dto';

@ApiTags('Question Banks')
@ApiBearerAuth('JWT')
@Controller('question-banks')
export class QuestionBankController {
  constructor(private service: QuestionBankService) {}

  @Get()
  @ApiOperation({ summary: 'List all question banks' })
  @ApiQuery({ name: 'search', required: false, example: 'Riyaziyyat' })
  @ApiQuery({ name: 'subject', required: false, example: 'Fizika' })
  @ApiResponse({ status: 200, description: 'List of question banks' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: QuestionBankFilterDto) {
    return this.service.findAllBanks(user, filter);
  }

  @Post()
  @Roles(Role.TEACHER, Role.COURSE, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a new question bank' })
  @ApiBody({ type: CreateQuestionBankDto })
  @ApiResponse({ status: 201, description: 'Question bank created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateQuestionBankDto, @CurrentUser() user: User) {
    return this.service.createBank(dto, user);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a question bank' })
  @ApiBody({ type: UpdateQuestionBankDto })
  @ApiResponse({ status: 200, description: 'Question bank updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionBankDto,
    @CurrentUser() user: User,
  ) {
    return this.service.updateBank(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a question bank' })
  @ApiResponse({ status: 200, description: 'Question bank deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.removeBank(id, user);
  }

  @Patch(':id/share')
  @ApiOperation({ summary: 'Toggle sharing status of a question bank' })
  @ApiResponse({ status: 200, description: 'Share status toggled' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  toggleShare(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.toggleShare(id, user);
  }

  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Duplicate a question bank' })
  @ApiResponse({ status: 201, description: 'Question bank duplicated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  duplicate(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.duplicateBank(id, user);
  }

  @Get(':id/export')
  @ApiOperation({ summary: 'Export a question bank as JSON' })
  @ApiResponse({ status: 200, description: 'Question bank export data' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  exportBank(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.exportBank(id, user);
  }

  @Post('import')
  @ApiOperation({ summary: 'Import a question bank from JSON' })
  @ApiBody({ type: ImportBankDto })
  @ApiResponse({ status: 201, description: 'Question bank imported' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  importBank(@Body() dto: ImportBankDto, @CurrentUser() user: User) {
    return this.service.importBank(dto, user);
  }
}
