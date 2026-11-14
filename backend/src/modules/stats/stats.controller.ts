import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../core/guards/public.decorator';
import { StatsService } from './stats.service';

@ApiTags('stats')
@Public()
@Controller('stats')
export class StatsController {
    constructor(private readonly statsService: StatsService) {}

    /** Totals, per-region counts and the top-10 leaderboard (nicknames only). */
    @Get()
    get() {
        return this.statsService.publicStats();
    }
}
