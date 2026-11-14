import { Exclude } from 'class-transformer';
import { Check, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { AgeRange, Region } from '../../../core/common/constants';

/**
 * An anonymous contributor. No real names or contact details, by design:
 * nickname, region, native-speaker flag, age range and the consent timestamp only.
 */
@Entity('contributors')
@Check(
    'CHK_contributors_region',
    `"region" IN ('shahniya', 'bordkhun', 'khormuj', 'kaki', 'other')`,
)
@Check('CHK_contributors_ageRange', `"ageRange" IN ('under18', '18-30', '31-50', '51+')`)
export class Contributor {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** sha256 of the token handed to the browser; the token itself is never stored. */
    @Exclude()
    @Column({ type: 'varchar', length: 64, unique: true })
    tokenHash: string;

    @Column({ type: 'varchar', length: 40 })
    nickname: string;

    @Column({ type: 'varchar', length: 32 })
    region: Region;

    @Column({ type: 'boolean' })
    isNative: boolean;

    @Column({ type: 'varchar', length: 16 })
    ageRange: AgeRange;

    @Column({ type: 'timestamptz' })
    consentAt: Date;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
