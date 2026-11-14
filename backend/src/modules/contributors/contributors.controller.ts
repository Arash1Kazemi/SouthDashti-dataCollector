import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CONTRIBUTOR_TOKEN_HEADER } from '../../core/common/constants';
import { ContributorGuard, CurrentContributor } from '../../core/guards/contributor.guard';
import { Public } from '../../core/guards/public.decorator';
import { ContributorsService } from './contributors.service';
import { JoinDto } from './dto/join.dto';
import { Contributor } from './entities/contributor.entity';

@ApiTags('contributors')
@Public()
@Controller('contributors')
export class ContributorsController {
    constructor(private readonly contributorsService: ContributorsService) {}

    /** Sign up anonymously. The returned token is the contributor's only credential. */
    @Throttle({ default: { ttl: 60_000, limit: 5 } })
    @Post()
    join(@Body() dto: JoinDto) {
        return this.contributorsService.join(dto);
    }

    @ApiHeader({ name: CONTRIBUTOR_TOKEN_HEADER, required: true })
    @UseGuards(ContributorGuard)
    @Get('me')
    async me(@CurrentContributor() contributor: Contributor) {
        return {
            contributor,
            progress: await this.contributorsService.progress(contributor.id),
        };
    }
}
