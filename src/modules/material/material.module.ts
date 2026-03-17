import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Material } from './entities/material.entity';
import { MaterialCategoryEntity } from './entities/material-category.entity';
import { Student } from '../student/entities/student.entity';
import { MaterialController } from './material.controller';
import { StudentMaterialController } from './student-material.controller';
import { MaterialCategoryController } from './material-category.controller';
import { MaterialService } from './material.service';
import { MaterialCategoryService } from './material-category.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Material,
      MaterialCategoryEntity,
      Student,
    ]),
  ],
  controllers: [
    MaterialController,
    StudentMaterialController,
    MaterialCategoryController,
  ],
  providers: [MaterialService, MaterialCategoryService],
  exports: [MaterialService, MaterialCategoryService],
})
export class MaterialModule {}
