import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ADMIN_REVIEW_VERDICTS, type AdminReviewVerdict } from '../../../core/common/constants';

export class AdminReviewIdDto {
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(2147483647)
    id: number;
}

export class AdminReviewQueryDto {
    @IsOptional()
    @IsIn(['pending', 'reviewed'])
    status?: 'pending' | 'reviewed';

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(2147483647)
    after?: number;
}

export class UpdateAdminReviewDto {
    @IsIn(ADMIN_REVIEW_VERDICTS)
    verdict: AdminReviewVerdict;
}
