import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SubjectService } from './subject.service';
import { CreateSubjectDto, UpdateSubjectDto } from './dto/subject.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { User } from '../../users/user.entity';
import { Role } from '../../shared/types/enums';

@ApiTags('Subjects')
@ApiBearerAuth('JWT')
@Controller('subjects')
export class SubjectController {
  constructor(private readonly service: SubjectService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'List subjects (scoped by role)' })
  findAll(@CurrentUser() user: User) {
    return this.service.findAll(user);
  }

  @Post()
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Create a subject' })
  create(@Body() dto: CreateSubjectDto, @CurrentUser() user: User) {
    return this.service.create(dto, user);
  }

  @Put(':id')
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Update a subject' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSubjectDto,
    @CurrentUser() user: User,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.COURSE, Role.TEACHER)
  @ApiOperation({ summary: 'Delete a subject' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.remove(id, user);
  }
}
