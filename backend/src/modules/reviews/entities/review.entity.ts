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
import type { ReviewVerdict } from '../../../core/common/constants';
import { Contributor } from '../../contributors/entities/contributor.entity';
import { Translation } from '../../translations/entities/translation.entity';

/** A native speaker's verdict on someone else's translation from the same region. */
@Entity('reviews')
@Unique('UQ_reviews_once', ['translationId', 'reviewerId'])
@Check('CHK_reviews_verdict', `"verdict" IN ('up', 'down', 'edit')`)
@Check('CHK_reviews_edit_has_text', `"verdict" <> 'edit' OR "editedText" IS NOT NULL`)
export class Review {
    @PrimaryGeneratedColumn()
    id: number;

    @Index()
    @Column({ type: 'int' })
    translationId: number;

    @ManyToOne(() => Translation, { onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'translationId' })
    translation: Translation;

    @Index()
    @Column({ type: 'uuid' })
    reviewerId: string;

    @ManyToOne(() => Contributor, { onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'reviewerId' })
    reviewer: Contributor;

    @Column({ type: 'varchar', length: 8 })
    verdict: ReviewVerdict;

    /** Corrected Dashti text (verdict = edit). */
    @Column({ type: 'text', nullable: true })
    editedText: string | null;

    /** Corrected Dashti answer (verdict = edit on a qa translation). */
    @Column({ type: 'text', nullable: true })
    editedAnswerText: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
