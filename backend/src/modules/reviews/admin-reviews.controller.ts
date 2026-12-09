import { Body, Controller, Get, Header, Param, Patch, Query } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import {
    AdminReviewIdDto,
    AdminReviewQueryDto,
    UpdateAdminReviewDto,
} from './dto/admin-review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('admin')
@ApiSecurity('admin-key')
@Controller('admin/reviews')
export class AdminReviewsController {
    constructor(private readonly reviewsService: ReviewsService) {}

    @Get()
    @Header('Cache-Control', 'no-store')
    list(@Query() query: AdminReviewQueryDto) {
        return this.reviewsService.listForAdmin(query.status === 'reviewed', query.after);
    }

    @Patch(':id')
    update(@Param() params: AdminReviewIdDto, @Body() dto: UpdateAdminReviewDto) {
        return this.reviewsService.setAdminVerdict(params.id, dto.verdict);
    }
}
