import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { MonthlyReportService } from './monthly-report.service';
import {
  GenerateReportsDto,
  UpdateReportDto,
  SendAllDto,
} from './dto/monthly-report.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Monthly Reports')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('monthly-reports')
export class MonthlyReportController {
  constructor(private service: MonthlyReportService) {}

  // IMPORTANT: static routes BEFORE :id param route

  @Get('parent')
  @ApiOperation({
    summary: 'Get sent monthly reports for the authenticated parents children',
  })
  @ApiQuery({ name: 'studentId', required: false })
  getParentReports(
    @CurrentUser() user: User,
    @Query('studentId') studentId?: string,
  ) {
    return this.service.getParentReports(user, studentId);
  }

  @Post('generate')
  @ApiOperation({
    summary: 'Bulk generate (or regenerate) monthly reports for a class',
  })
  generate(@Body() dto: GenerateReportsDto, @CurrentUser() user: User) {
    return this.service.generate(dto, user);
  }

  @Post('send-all')
  @ApiOperation({ summary: 'Send all draft reports for a class/month/year' })
  sendAll(@Body() dto: SendAllDto) {
    return this.service.sendAll(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List monthly reports' })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'month', required: false })
  @ApiQuery({ name: 'year', required: false })
  findAll(
    @CurrentUser() user: User,
    @Query('classId') classId?: string,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    return this.service.findAll(
      user,
      classId,
      month ? parseInt(month, 10) : undefined,
      year ? parseInt(year, 10) : undefined,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single monthly report by ID' })
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update teacher comment or status on a report' })
  update(@Param('id') id: string, @Body() dto: UpdateReportDto) {
    return this.service.update(id, dto);
  }

  @Post(':id/send')
  @ApiOperation({ summary: 'Mark a single report as sent' })
  send(@Param('id') id: string) {
    return this.service.send(id);
  }
}
