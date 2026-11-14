import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { CONTRIBUTOR_TOKEN_HEADER } from '../../core/common/constants';
import { ContributorGuard, CurrentContributor } from '../../core/guards/contributor.guard';
import { Public } from '../../core/guards/public.decorator';
import { Contributor } from '../contributors/entities/contributor.entity';
import { CreateSkipDto } from './dto/create-skip.dto';
import { CreateTranslationDto } from './dto/create-translation.dto';
import { TranslationsService } from './translations.service';

@ApiTags('translations')
@ApiHeader({ name: CONTRIBUTOR_TOKEN_HEADER, required: true })
@Public()
@UseGuards(ContributorGuard)
@Controller()
export class TranslationsController {
    constructor(private readonly translationsService: TranslationsService) {}

    @Post('translations')
    create(@CurrentContributor() me: Contributor, @Body() dto: CreateTranslationDto) {
        return this.translationsService.create(me, dto);
    }

    @Post('skips')
    skip(@CurrentContributor() me: Contributor, @Body() dto: CreateSkipDto) {
        return this.translationsService.skip(me, dto);
    }
}
