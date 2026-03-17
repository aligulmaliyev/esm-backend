import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuestionBank } from './entities/question-bank.entity';
import { Question } from './entities/question.entity';
import { QuestionBankController } from './question-bank.controller';
import { QuestionController } from './question.controller';
import { TagController } from './tag.controller';
import { QuestionBankService } from './question-bank.service';
import { QuestionService } from './question.service';
import { TagService } from './tag.service';

@Module({
  imports: [TypeOrmModule.forFeature([QuestionBank, Question])],
  controllers: [QuestionBankController, QuestionController, TagController],
  providers: [QuestionBankService, QuestionService, TagService],
  exports: [QuestionService],
})
export class QuestionBankModule {}
