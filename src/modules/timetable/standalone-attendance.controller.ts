import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsOptional, IsString, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../../users/user.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { Student } from '../student/entities/student.entity';

// ── DTOs ────────────────────────────────────────────────────────────────────

class AttendanceQueryDto {
  @IsOptional() @IsString() studentId?: string;
  @IsOptional() @IsString() classId?: string;
  @IsOptional() @IsString() month?: string;
}

class AttendanceRecordInputDto {
  @IsString() studentId!: string;
  @IsString() status!: string;
  @IsOptional() @IsString() note?: string;
}

class RecordAttendanceDto {
  @IsString() classId!: string;
  @IsString() date!: string;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordInputDto)
  records!: AttendanceRecordInputDto[];
}

// Month abbreviations in Azerbaijani
const AZ_MONTHS: Record<string, string> = {
  '01': 'Yanvar',
  '02': 'Fevral',
  '03': 'Mart',
  '04': 'Aprel',
  '05': 'May',
  '06': 'İyun',
  '07': 'İyul',
  '08': 'Avqust',
  '09': 'Sentyabr',
  '10': 'Oktyabr',
  '11': 'Noyabr',
  '12': 'Dekabr',
};

@ApiTags('Attendance')
@ApiBearerAuth('JWT')
@Controller('attendance')
@UseGuards(JwtAuthGuard)
export class StandaloneAttendanceController {
  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly attendanceRepo: Repository<AttendanceRecord>,
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
  ) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Get monthly attendance summary for a student (parent heatmap)',
  })
  async getSummary(
    @Query() query: AttendanceQueryDto,
    @CurrentUser() user: User,
  ) {
    const qb = this.attendanceRepo.createQueryBuilder('r');

    if (query.studentId) {
      qb.where('r.student_id = :sid', { sid: query.studentId });
    } else {
      // For parent: find their children
      const children = await this.studentRepo.find({
        where: { parentId: user.id },
      });
      const childIds = children.map((c) => c.id);
      if (childIds.length > 0) {
        qb.where('r.student_id = ANY(:ids)', { ids: childIds });
      } else {
        return { data: [] };
      }
    }

    const records = await qb.orderBy('r.date', 'ASC').getMany();

    // Group by month
    const monthMap: Record<string, { present: number; total: number }> = {};
    for (const r of records) {
      const month = r.date.slice(0, 7); // "YYYY-MM"
      if (!monthMap[month]) monthMap[month] = { present: 0, total: 0 };
      monthMap[month].total++;
      if (r.status === 'PRESENT' || r.status === 'EXCUSED')
        monthMap[month].present++;
    }

    const data = Object.entries(monthMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, { present, total }]) => ({
        month,
        label: AZ_MONTHS[month.slice(5, 7)] ?? month,
        rate: total > 0 ? Math.round((present / total) * 100) : 0,
        present,
        total,
      }));

    return { data };
  }

  @Get()
  @ApiOperation({
    summary: 'Get attendance records by studentId, classId, or month',
  })
  async getAttendance(@Query() query: AttendanceQueryDto) {
    const qb = this.attendanceRepo.createQueryBuilder('r');

    if (query.studentId) {
      qb.andWhere('r.student_id = :sid', { sid: query.studentId });
    }
    if (query.classId) {
      qb.andWhere('r.class_id = :cid', { cid: query.classId });
    }
    if (query.month) {
      qb.andWhere('r.date LIKE :month', { month: `${query.month}%` });
    }

    const data = await qb.orderBy('r.date', 'DESC').getMany();
    return { data };
  }

  @Post()
  @ApiOperation({
    summary: 'Record attendance for a class (body: { classId, date, records })',
  })
  async recordAttendance(
    @Body() body: RecordAttendanceDto,
    @CurrentUser() user: User,
  ) {
    const results: AttendanceRecord[] = [];

    for (const rec of body.records) {
      const student = await this.studentRepo.findOne({
        where: { id: rec.studentId },
      });

      const existing = await this.attendanceRepo.findOne({
        where: {
          classId: body.classId,
          studentId: rec.studentId,
          date: body.date,
        },
      });

      if (existing) {
        await this.attendanceRepo.update(existing.id, {
          status: rec.status,
          note: rec.note ?? null,
        } as Partial<AttendanceRecord>);
        const updated = await this.attendanceRepo.findOne({
          where: { id: existing.id },
        });
        if (updated) results.push(updated);
      } else {
        const record = this.attendanceRepo.create({
          classId: body.classId,
          studentId: rec.studentId,
          studentName: student
            ? `${student.firstName} ${student.lastName}`
            : rec.studentId,
          date: body.date,
          status: rec.status,
          note: rec.note ?? null,
          teacherId: user.id,
        });
        results.push(await this.attendanceRepo.save(record));
      }
    }

    return { data: results };
  }
}
