import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
    ValidateNested,
} from 'class-validator';
import { MAX_TEXT_LENGTH } from '../../../core/common/constants';

class StatementItemDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    fa: string;

    @IsOptional()
    @IsString()
    @MaxLength(32)
    category?: string;
}

class QaItemDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    q: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(MAX_TEXT_LENGTH)
    a: string;

    @IsOptional()
    @IsString()
    @MaxLength(32)
    category?: string;
}

/** Same shape as data/sentences.json. */
export class ImportPromptsDto {
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(5000)
    @ValidateNested({ each: true })
    @Type(() => StatementItemDto)
    statements?: StatementItemDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(5000)
    @ValidateNested({ each: true })
    @Type(() => QaItemDto)
    qa?: QaItemDto[];
}
