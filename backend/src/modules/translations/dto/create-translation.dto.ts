import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { MAX_TEXT_LENGTH } from '../../../core/common/constants';
import { normalizeText } from '../../../core/common/text';

const normalize = ({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeText(value) : value;

export class CreateTranslationDto {
    @IsInt()
    @Min(1)
    promptId: number;

    /** Dashti statement, or the Dashti question for a qa prompt. */
    @Transform(normalize)
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    text: string;

    /** Dashti answer. Required for qa prompts, rejected for statements. */
    @IsOptional()
    @Transform(normalize)
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    answerText?: string;
}
