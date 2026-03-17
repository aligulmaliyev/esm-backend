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
import { QuestionService } from './question.service';
import {
  BulkActionDto,
  BulkDuplicateDto,
  CreateQuestionDto,
  QuestionFilterDto,
  RandomQuestionsDto,
  UpdateQuestionDto,
} from './dto/question.dto';

@ApiTags('Questions')
@ApiBearerAuth('JWT')
@Controller('questions')
export class QuestionController {
  constructor(private service: QuestionService) {}

  @Get()
  @ApiOperation({ summary: 'List all questions (filtered by role and bank)' })
  @ApiQuery({ name: 'bankId', required: false })
  @ApiQuery({ name: 'type', required: false, example: 'MCQ' })
  @ApiQuery({ name: 'difficulty', required: false, example: 'MEDIUM' })
  @ApiQuery({ name: 'topic', required: false, example: 'Algebra' })
  @ApiQuery({ name: 'search', required: false, example: 'x²' })
  @ApiQuery({ name: 'favorites', required: false, example: false })
  @ApiQuery({ name: 'standalone', required: false, example: false })
  @ApiQuery({ name: 'status', required: false, example: 'active' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Paginated list of questions' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: QuestionFilterDto) {
    return this.service.findAll(user, filter);
  }

  @Post('bulk')
  @Roles(Role.TEACHER, Role.COURSE, Role.SUPER_ADMIN)
  @ApiOperation({
    summary:
      'Bulk action on questions (delete, move, tag, difficulty, favorite)',
  })
  @ApiBody({ type: BulkActionDto })
  @ApiResponse({ status: 200, description: 'Bulk action result' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  bulkAction(@Body() dto: BulkActionDto, @CurrentUser() user: User) {
    return this.service.bulkAction(dto, user);
  }

  @Post('bulk/duplicate')
  @Roles(Role.TEACHER, Role.COURSE, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Bulk duplicate questions' })
  @ApiBody({ type: BulkDuplicateDto })
  @ApiResponse({ status: 201, description: 'Questions duplicated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  bulkDuplicate(@Body() dto: BulkDuplicateDto, @CurrentUser() user: User) {
    return this.service.bulkDuplicate(dto, user);
  }

  @Post('random')
  @ApiOperation({ summary: 'Get random questions matching criteria' })
  @ApiBody({ type: RandomQuestionsDto })
  @ApiResponse({ status: 200, description: 'Random questions selected' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  randomQuestions(@Body() dto: RandomQuestionsDto, @CurrentUser() user: User) {
    return this.service.randomQuestions(dto, user);
  }

  @Get(':id/analytics')
  @ApiOperation({ summary: 'Get usage analytics for a question' })
  @ApiResponse({ status: 200, description: 'Question analytics' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getAnalytics(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getAnalytics(id, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get question by ID' })
  @ApiResponse({ status: 200, description: 'Question detail' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Question not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.findOne(id, user);
  }

  @Post()
  @Roles(Role.TEACHER, Role.COURSE, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a new question' })
  @ApiBody({ type: CreateQuestionDto })
  @ApiResponse({ status: 201, description: 'Question created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateQuestionDto, @CurrentUser() user: User) {
    return this.service.create(dto, user);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a question' })
  @ApiBody({ type: UpdateQuestionDto })
  @ApiResponse({ status: 200, description: 'Question updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionDto,
    @CurrentUser() user: User,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a question' })
  @ApiResponse({ status: 200, description: 'Question deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.remove(id, user);
  }

  @Patch(':id/favorite')
  @ApiOperation({ summary: 'Toggle favorite status of a question' })
  @ApiResponse({ status: 200, description: 'Favorite toggled' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  toggleFavorite(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.toggleFavorite(id, user);
  }

  @Patch(':id/active')
  @ApiOperation({ summary: 'Toggle active status of a question' })
  @ApiResponse({ status: 200, description: 'Active status toggled' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  toggleActive(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.toggleActive(id, user);
  }
}
