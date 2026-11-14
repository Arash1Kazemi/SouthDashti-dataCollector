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
import type { SkipReason } from '../../../core/common/constants';
import { Contributor } from '../../contributors/entities/contributor.entity';
import { Prompt } from '../../prompts/entities/prompt.entity';

/** A contributor passed on a prompt, so it isn't shown to them again. */
@Entity('skips')
@Unique('UQ_skips_once', ['promptId', 'contributorId'])
@Check('CHK_skips_reason', `"reason" IN ('skip', 'unnatural')`)
export class Skip {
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

    @Column({ type: 'varchar', length: 16 })
    reason: SkipReason;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
