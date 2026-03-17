import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../shared/types/enums';
import { User } from '../../users/user.entity';
import { ParentChildrenService } from './parent-children.service';

@ApiTags('Parent — Children')
@ApiBearerAuth('JWT')
@Controller('parent/children')
@Roles(Role.PARENT)
export class ParentChildrenController {
  constructor(private readonly service: ParentChildrenService) {}

  @Get()
  @ApiOperation({ summary: 'List parent children with basic stats' })
  getChildren(@CurrentUser() user: User) {
    return this.service.getChildren(user);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get full child detail with stats, exams, homework, attendance',
  })
  getChild(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChild(id, user);
  }

  @Get(':id/materials')
  @ApiOperation({ summary: "Get child's class materials" })
  getChildMaterials(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChildMaterials(id, user);
  }

  @Get(':id/behavior')
  @ApiOperation({
    summary: "Get child's behavior records (future feature — returns empty)",
  })
  getChildBehavior(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChildBehavior(id, user);
  }

  @Get(':id/report-cards')
  @ApiOperation({ summary: "Get child's sent monthly report cards" })
  getChildReportCards(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChildReportCards(id, user);
  }

  @Get(':id/exams')
  @ApiOperation({ summary: "Get child's exam attempts" })
  getChildExams(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChildExams(id, user);
  }

  @Get(':id/homework')
  @ApiOperation({ summary: "Get child's homework list with submission status" })
  getChildHomework(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChildHomework(id, user);
  }

  @Get(':id/attendance')
  @ApiOperation({ summary: "Get child's attendance records" })
  getChildAttendance(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.getChildAttendance(id, user);
  }
}
