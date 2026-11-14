import { IsIn, IsOptional } from 'class-validator';
import { TASK_TYPES, type TaskType } from '../../../core/common/constants';

export class NextTaskQueryDto {
    /** Restrict to one task type. Omitted: a weighted mix of all three. */
    @IsOptional()
    @IsIn(TASK_TYPES)
    type?: TaskType;
}
