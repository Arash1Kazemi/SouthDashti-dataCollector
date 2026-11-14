import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { CONTRIBUTOR_TOKEN_HEADER } from '../../core/common/constants';
import { ContributorGuard, CurrentContributor } from '../../core/guards/contributor.guard';
import { Public } from '../../core/guards/public.decorator';
import { Contributor } from '../contributors/entities/contributor.entity';
import { NextTaskQueryDto } from './dto/next-task-query.dto';
import { TasksService } from './tasks.service';

@ApiTags('tasks')
@ApiHeader({ name: CONTRIBUTOR_TOKEN_HEADER, required: true })
@Public()
@UseGuards(ContributorGuard)
@Controller('tasks')
export class TasksController {
    constructor(private readonly tasksService: TasksService) {}

    @Get('next')
    next(@CurrentContributor() me: Contributor, @Query() query: NextTaskQueryDto) {
        return this.tasksService.next(me, query.type);
    }
}
