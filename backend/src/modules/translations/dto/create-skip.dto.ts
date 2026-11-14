import { IsIn, IsInt, Min } from 'class-validator';
import { SKIP_REASONS, type SkipReason } from '../../../core/common/constants';

export class CreateSkipDto {
    @IsInt()
    @Min(1)
    promptId: number;

    /** skip: too hard / not sure. unnatural: the sentence doesn't fit Dashti. */
    @IsIn(SKIP_REASONS)
    reason: SkipReason;
}
