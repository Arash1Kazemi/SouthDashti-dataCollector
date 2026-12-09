import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
} from 'typeorm';
import type { AdminReviewVerdict } from '../../../core/common/constants';
import { Contributor } from '../../contributors/entities/contributor.entity';
import { Prompt } from '../../prompts/entities/prompt.entity';

/** One contributor's Dashti version of a prompt. */
@Entity('translations')
@Unique('UQ_translations_once', ['promptId', 'contributorId'])
@Index('IDX_translations_review_pick', ['reviewCount'])
@Check('CHK_translations_admin_verdict', `"adminVerdict" IN ('approved', 'rejected')`)
export class Translation {
    @PrimaryGeneratedColumn()
    id: number;

    @Index()
    @Column({ type: 'int' })
    promptId: number;

    @ManyToOne(() => Prompt, { onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'promptId' })
    prompt: Prompt;

    @Index()
    @Column({ type: 'uuid' })
    contributorId: string;

    @ManyToOne(() => Contributor, { onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'contributorId' })
    contributor: Contributor;

    /** Dashti statement, or the Dashti question for a qa prompt. */
    @Column({ type: 'text' })
    text: string;

    /** Dashti answer, qa prompts only. */
    @Column({ type: 'text', nullable: true })
    answerText: string | null;

    /** `text` exactly as submitted. Null for rows saved before verbatim capture. */
    @Column({ type: 'text', nullable: true })
    textRaw: string | null;

    /** `answerText` exactly as submitted. */
    @Column({ type: 'text', nullable: true })
    answerTextRaw: string | null;

    /** NORMALIZATION_VERSION that produced `text`/`answerText` from the raw fields. Null: unknown. */
    @Column({ type: 'smallint', nullable: true })
    normalizationVersion: number | null;

    @Column({ type: 'int', default: 0 })
    reviewCount: number;

    @Column({ type: 'int', default: 0 })
    upVotes: number;

    /** Includes edits: an edit means the reviewer would not keep the original as is. */
    @Column({ type: 'int', default: 0 })
    downVotes: number;

    @Column({ type: 'varchar', length: 8, nullable: true })
    adminVerdict: AdminReviewVerdict | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
