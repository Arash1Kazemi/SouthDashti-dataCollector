import { Exclude } from 'class-transformer';
import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import type { AgeRange, Region } from '../../../core/common/constants';
import { ConsentNotice } from './consent-notice.entity';

/**
 * An anonymous contributor. No real names or contact details, by design:
 * nickname, region, native-speaker flag, age range and what they consented to, and when.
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

    /** The notice accepted at sign-up. Null for contributors who joined before versions were recorded. */
    @Column({ type: 'varchar', length: 32, nullable: true })
    consentVersion: string | null;

    @ManyToOne(() => ConsentNotice, { onDelete: 'RESTRICT', nullable: true })
    @JoinColumn({ name: 'consentVersion' })
    consentNotice?: ConsentNotice | null;

    /** Set when the contributor withdraws. Their texts and edits leave every future export. */
    @Column({ type: 'timestamptz', nullable: true })
    withdrawnAt: Date | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
