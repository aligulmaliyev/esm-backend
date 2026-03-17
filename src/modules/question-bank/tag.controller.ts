import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { TagService } from './tag.service';

@ApiTags('Tags')
@ApiBearerAuth('JWT')
@Controller('tags')
export class TagController {
  constructor(private service: TagService) {}

  @Get()
  @ApiOperation({ summary: 'List all question tags for the current user' })
  @ApiResponse({ status: 200, description: 'List of tags' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  findAll(@CurrentUser() user: User) {
    return this.service.findAll(user);
  }

  @Patch(':name/rename')
  @ApiOperation({ summary: 'Rename a tag across all questions' })
  @ApiResponse({ status: 200, description: 'Tag renamed' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  rename(
    @Param('name') name: string,
    @Body() dto: { newName: string },
    @CurrentUser() user: User,
  ) {
    return this.service.rename(name, dto.newName, user);
  }

  @Post('merge')
  @ApiOperation({ summary: 'Merge source tag into target tag' })
  @ApiResponse({ status: 200, description: 'Tags merged' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  merge(
    @Body() dto: { source: string; target: string },
    @CurrentUser() user: User,
  ) {
    return this.service.merge(dto.source, dto.target, user);
  }

  @Delete(':name')
  @ApiOperation({ summary: 'Delete a tag from all questions' })
  @ApiResponse({ status: 200, description: 'Tag deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  remove(@Param('name') name: string, @CurrentUser() user: User) {
    return this.service.remove(name, user);
  }
}
