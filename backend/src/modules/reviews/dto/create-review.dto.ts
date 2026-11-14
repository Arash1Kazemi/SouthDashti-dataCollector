import { Transform } from 'class-transformer';
import {
    IsIn,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
    Min,
    ValidateIf,
} from 'class-validator';
import {
    MAX_TEXT_LENGTH,
    REVIEW_VERDICTS,
    type ReviewVerdict,
} from '../../../core/common/constants';
import { normalizeText } from '../../../core/common/text';

const normalize = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeText(value) : value;

export class CreateReviewDto {
    @IsInt()
    @Min(1)
    translationId: number;

    @IsIn(REVIEW_VERDICTS)
    verdict: ReviewVerdict;

    /** Corrected Dashti text. Required when verdict = edit. */
    @ValidateIf((o: CreateReviewDto) => o.verdict === 'edit' || o.editedText !== undefined)
    @Transform(normalize)
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    editedText?: string;

    /** Corrected Dashti answer (qa translations, verdict = edit). */
    @IsOptional()
    @Transform(normalize)
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    editedAnswerText?: string;
}
