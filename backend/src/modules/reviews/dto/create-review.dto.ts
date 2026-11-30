import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import {
    MAX_TEXT_LENGTH,
    REVIEW_VERDICTS,
    type ReviewVerdict,
} from '../../../core/common/constants';
import { IsNotBlank } from '../../../core/common/is-not-blank.decorator';

// Edited text arrives exactly as typed. The service stores it verbatim and normalized.
export class CreateReviewDto {
    @IsInt()
    @Min(1)
    translationId: number;

    @IsIn(REVIEW_VERDICTS)
    verdict: ReviewVerdict;

    /** Corrected Dashti text. Required when verdict = edit. */
    @ValidateIf((o: CreateReviewDto) => o.verdict === 'edit' || o.editedText !== undefined)
    @IsString()
    @IsNotBlank()
    @MaxLength(MAX_TEXT_LENGTH)
    editedText?: string;

    /** Corrected Dashti answer (qa translations, verdict = edit). */
    @IsOptional()
    @IsString()
    @IsNotBlank()
    @MaxLength(MAX_TEXT_LENGTH)
    editedAnswerText?: string;
}
