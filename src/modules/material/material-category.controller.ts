import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import {
  MaterialCategoryService,
  CreateCategoryDto,
  UpdateCategoryDto,
} from './material-category.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';

@ApiTags('Material Categories')
@ApiBearerAuth('JWT')
@Controller('material-categories')
export class MaterialCategoryController {
  constructor(private categoryService: MaterialCategoryService) {}

  @Get()
  @ApiOperation({ summary: 'List categories (system + own custom)' })
  findAll(@CurrentUser() user: User) {
    return this.categoryService.findAll(user);
  }

  @Post()
  @ApiOperation({ summary: 'Create custom category' })
  create(@Body() dto: CreateCategoryDto, @CurrentUser() user: User) {
    return this.categoryService.create(dto, user);
  }

  // Static before :id
  @Patch('reorder')
  @ApiOperation({ summary: 'Reorder categories by id array' })
  reorder(@Body() dto: { ids: string[] }) {
    return this.categoryService.reorder(dto.ids);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update category (name, icon, color)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.update(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete custom category (system categories rejected)' })
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.categoryService.remove(id, user);
  }
}
