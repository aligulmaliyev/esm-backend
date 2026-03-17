import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
import { ParentService } from './parent.service';
import { CreateParentDto } from './dto/create-parent.dto';
import { UpdateParentDto } from './dto/update-parent.dto';
import { ParentFilterDto } from './dto/parent-filter.dto';

@ApiTags('Parents')
@ApiBearerAuth('JWT')
@Controller('parents')
export class ParentController {
  constructor(private parentService: ParentService) {}

  @Get()
  @ApiOperation({ summary: 'List all parents (filtered by role)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Rauf' })
  @ApiResponse({ status: 200, description: 'Paginated list of parents' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User, @Query() filter: ParentFilterDto) {
    return this.parentService.findAll(user, filter);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get parent by ID' })
  @ApiResponse({ status: 200, description: 'Parent detail' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Parent not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.parentService.findOne(id, user);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Create a new parent account' })
  @ApiBody({ type: CreateParentDto })
  @ApiResponse({ status: 201, description: 'Parent created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  create(@Body() dto: CreateParentDto, @CurrentUser() user: User) {
    return this.parentService.create(dto, user);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Update a parent account' })
  @ApiBody({ type: UpdateParentDto })
  @ApiResponse({ status: 200, description: 'Parent updated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Parent not found' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateParentDto,
    @CurrentUser() user: User,
  ) {
    return this.parentService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Delete a parent account' })
  @ApiResponse({ status: 200, description: 'Parent deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Parent not found' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.parentService.remove(id, user);
  }

  @Post(':id/children/:studentId')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Link a student to a parent' })
  @ApiResponse({ status: 200, description: 'Child linked to parent' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  linkChild(
    @Param('id') parentId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: User,
  ) {
    return this.parentService.linkChild(parentId, studentId, user);
  }

  @Delete(':id/children/:studentId')
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Unlink a student from a parent' })
  @ApiResponse({ status: 200, description: 'Child unlinked from parent' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  unlinkChild(
    @Param('id') parentId: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: User,
  ) {
    return this.parentService.unlinkChild(parentId, studentId, user);
  }
}
