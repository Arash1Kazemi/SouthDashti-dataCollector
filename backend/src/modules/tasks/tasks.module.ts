import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContributorsModule } from '../contributors/contributors.module';
import { Prompt } from '../prompts/entities/prompt.entity';
import { Translation } from '../translations/entities/translation.entity';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
    imports: [TypeOrmModule.forFeature([Prompt, Translation]), ContributorsModule],
    controllers: [TasksController],
    providers: [TasksService],
})
export class TasksModule {}
