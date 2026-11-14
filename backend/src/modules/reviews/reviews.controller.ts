import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { CONTRIBUTOR_TOKEN_HEADER } from '../../core/common/constants';
import { ContributorGuard, CurrentContributor } from '../../core/guards/contributor.guard';
import { Public } from '../../core/guards/public.decorator';
import { Contributor } from '../contributors/entities/contributor.entity';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@ApiHeader({ name: CONTRIBUTOR_TOKEN_HEADER, required: true })
@Public()
@UseGuards(ContributorGuard)
@Controller('reviews')
export class ReviewsController {
    constructor(private readonly reviewsService: ReviewsService) {}

    @Post()
    create(@CurrentContributor() me: Contributor, @Body() dto: CreateReviewDto) {
        return this.reviewsService.create(me, dto);
    }
}
