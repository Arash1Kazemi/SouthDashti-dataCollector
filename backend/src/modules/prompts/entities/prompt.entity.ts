import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    Unique,
} from 'typeorm';
import type { PromptKind } from '../../../core/common/constants';

/** A Persian sentence (or question + answer) shown to contributors for translation. */
@Entity('prompts')
@Unique('UQ_prompts_kind_faText', ['kind', 'faText'])
@Check('CHK_prompts_kind', `"kind" IN ('statement', 'qa')`)
@Check('CHK_prompts_qa_has_answer', `("kind" = 'qa') = ("faAnswer" IS NOT NULL)`)
@Index('IDX_prompts_pick', ['isActive', 'kind', 'translationCount'])
export class Prompt {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 16 })
    kind: PromptKind;

    /** Statement text, or the question for a qa prompt. */
    @Column({ type: 'text' })
    faText: string;

    /** Only for qa prompts. */
    @Column({ type: 'text', nullable: true })
    faAnswer: string | null;

    @Column({ type: 'varchar', length: 32, default: 'general' })
    category: string;

    /** Denormalised count so the least-covered prompts can be served first. */
    @Column({ type: 'int', default: 0 })
    translationCount: number;

    /** Inactive prompts are never served (e.g. many speakers marked them unnatural). */
    @Column({ type: 'boolean', default: true })
    isActive: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
