import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { IsNotBlank } from '../../../core/common/is-not-blank.decorator';
import { MAX_TEXT_LENGTH } from '../../../core/common/constants';

// Text arrives exactly as typed. The service stores it verbatim and normalized.
export class CreateTranslationDto {
    @IsInt()
    @Min(1)
    promptId: number;

    /** Dashti statement, or the Dashti question for a qa prompt. */
    @IsString()
    @IsNotBlank()
    @MaxLength(MAX_TEXT_LENGTH)
    text: string;

    /** Dashti answer. Required for qa prompts, rejected for statements. */
    @IsOptional()
    @IsString()
    @IsNotBlank()
    @MaxLength(MAX_TEXT_LENGTH)
    answerText?: string;
}
