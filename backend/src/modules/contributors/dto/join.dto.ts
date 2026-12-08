import { Transform } from 'class-transformer';
import {
    Equals,
    IsBoolean,
    IsIn,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';
import {
    CONSENT_VERSIONS,
    NICKNAME_MAX_LENGTH,
    REGIONS,
    type ConsentVersion,
    type Region,
} from '../../../core/common/constants';
import { normalizeText } from '../../../core/common/text';

export class JoinDto {
    /** A nickname shown on the leaderboard. Not a real name. */
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? normalizeText(value) : value,
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(NICKNAME_MAX_LENGTH)
    nickname: string;

    @IsIn(REGIONS)
    region: Region;

    @IsBoolean()
    isNative: boolean;

    /** No longer collected. Older cached sign-up pages still send it, so it's accepted and dropped. */
    @IsOptional()
    ageRange?: unknown;

    /** Must be true: the contributor agreed their translations may be used to train an open model. */
    @IsBoolean()
    @Equals(true, { message: 'consent must be given' })
    consent: boolean;

    /**
     * Which notice the contributor saw. Optional so an older cached page can still sign up;
     * those contributors get no version and stay out of training exports until mapped.
     */
    @IsOptional()
    @IsIn(CONSENT_VERSIONS)
    consentVersion?: ConsentVersion;
}
