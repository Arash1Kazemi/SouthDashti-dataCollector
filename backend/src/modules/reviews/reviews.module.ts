import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContributorsModule } from '../contributors/contributors.module';
import { AdminReviewsController } from './admin-reviews.controller';
import { Review } from './entities/review.entity';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
    imports: [TypeOrmModule.forFeature([Review]), ContributorsModule],
    controllers: [ReviewsController, AdminReviewsController],
    providers: [ReviewsService],
})
export class ReviewsModule {}
