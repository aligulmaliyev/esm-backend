import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SyllabusService } from './syllabus.service';
import {
  CreateSectionDto,
  UpdateSectionDto,
  ReorderSectionsDto,
} from './dto/create-section.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Syllabus')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller()
export class SyllabusController {
  constructor(private syllabusService: SyllabusService) {}

  @Get('classes/:classId/syllabus')
  @ApiOperation({
    summary: 'Get all syllabus sections for a class ordered by position',
  })
  getSections(@Param('classId') classId: string, @CurrentUser() user: User) {
    return this.syllabusService.getSections(classId, user);
  }

  @Post('classes/:classId/syllabus')
  @ApiOperation({ summary: 'Create a new syllabus section' })
  createSection(
    @Param('classId') classId: string,
    @Body() dto: CreateSectionDto,
    @CurrentUser() user: User,
  ) {
    return this.syllabusService.createSection(classId, dto, user);
  }

  // Static "reorder" segment MUST come before :sectionId param route
  @Patch('classes/:classId/syllabus/reorder')
  @ApiOperation({
    summary: 'Reorder syllabus sections by providing ordered array of IDs',
  })
  reorderSections(
    @Param('classId') classId: string,
    @Body() dto: ReorderSectionsDto,
  ) {
    return this.syllabusService.reorderSections(classId, dto);
  }

  @Put('syllabus/:sectionId')
  @ApiOperation({ summary: 'Update a syllabus section' })
  updateSection(
    @Param('sectionId') sectionId: string,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.syllabusService.updateSection(sectionId, dto);
  }

  @Delete('syllabus/:sectionId')
  @ApiOperation({ summary: 'Delete a syllabus section' })
  deleteSection(@Param('sectionId') sectionId: string) {
    return this.syllabusService.deleteSection(sectionId);
  }
}
