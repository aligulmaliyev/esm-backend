import { Controller, Get, Put, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { GradebookService } from './gradebook.service';
import { UpdateWeightsDto, OverrideScoreDto } from './dto/gradebook.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Gradebook')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('classes/:classId')
export class GradebookController {
  constructor(private service: GradebookService) {}

  @Get('gradebook')
  @ApiOperation({ summary: 'Get full gradebook matrix for a class' })
  getGradebook(@Param('classId') classId: string, @CurrentUser() user: User) {
    return this.service.getGradebook(classId, user);
  }

  // Static "weights" and "score" segments MUST come before any :something param
  @Put('gradebook/weights')
  @ApiOperation({ summary: 'Update gradebook weighting config for a class' })
  updateWeights(
    @Param('classId') classId: string,
    @Body() dto: UpdateWeightsDto,
  ) {
    return this.service.updateWeights(classId, dto);
  }

  @Put('gradebook/score')
  @ApiOperation({
    summary: 'Override a student score for a specific assessment',
  })
  overrideScore(
    @Param('classId') classId: string,
    @Body() dto: OverrideScoreDto,
  ) {
    return this.service.overrideScore(classId, dto);
  }
}
