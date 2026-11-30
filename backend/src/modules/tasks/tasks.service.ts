import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
    MAX_REVIEWS_PER_TRANSLATION,
    TASK_TYPES,
    TASK_WEIGHTS,
    type PromptKind,
    type TaskType,
} from '../../core/common/constants';
import { Contributor } from '../contributors/entities/contributor.entity';
import { Prompt } from '../prompts/entities/prompt.entity';
import { Review } from '../reviews/entities/review.entity';
import { Skip } from '../translations/entities/skip.entity';
import { Translation } from '../translations/entities/translation.entity';

export type Task =
    | {
          type: 'statement';
          promptId: number;
          category: string;
          faText: string;
      }
    | {
          type: 'qa';
          promptId: number;
          category: string;
          faText: string;
          faAnswer: string;
      }
    | {
          type: 'review';
          translationId: number;
          kind: PromptKind;
          category: string;
          faText: string;
          faAnswer: string | null;
          text: string;
          answerText: string | null;
      }
    | { type: 'done' };

/** Weighted random order of task types, e.g. ['qa', 'statement', 'review']. */
export function taskOrder(random: () => number = Math.random): TaskType[] {
    const remaining = [...TASK_TYPES];
    const order: TaskType[] = [];
    while (remaining.length > 0) {
        const total = remaining.reduce((sum, t) => sum + TASK_WEIGHTS[t], 0);
        let roll = random() * total;
        let index = remaining.findIndex((t) => (roll -= TASK_WEIGHTS[t]) < 0);
        if (index === -1) index = remaining.length - 1;
        order.push(remaining.splice(index, 1)[0]);
    }
    return order;
}

@Injectable()
export class TasksService {
    constructor(
        @InjectRepository(Prompt)
        private readonly promptRepo: Repository<Prompt>,
        @InjectRepository(Translation)
        private readonly translationRepo: Repository<Translation>,
    ) {}

    /**
     * The next piece of work for this contributor. With `only` set, just that type;
     * otherwise a weighted mix, falling through to the other types when one runs out.
     */
    async next(me: Contributor, only?: TaskType): Promise<Task> {
        const order = only ? [only] : taskOrder();
        for (const type of order) {
            const task =
                type === 'review' ? await this.pickReview(me) : await this.pickPrompt(me, type);
            if (task) return task;
        }
        return { type: 'done' };
    }

    /** Least-translated active prompt this contributor hasn't translated or skipped yet. */
    private async pickPrompt(me: Contributor, kind: PromptKind): Promise<Task | null> {
        const prompt = await this.promptRepo
            .createQueryBuilder('p')
            .where('p.isActive = true')
            .andWhere('p.kind = :kind', { kind })
            .andWhere((qb) => {
                const sub = qb
                    .subQuery()
                    .select('1')
                    .from(Translation, 't')
                    .where('t.promptId = p.id')
                    .andWhere('t.contributorId = :me')
                    .getQuery();
                return `NOT EXISTS ${sub}`;
            })
            .andWhere((qb) => {
                const sub = qb
                    .subQuery()
                    .select('1')
                    .from(Skip, 's')
                    .where('s.promptId = p.id')
                    .andWhere('s.contributorId = :me')
                    .getQuery();
                return `NOT EXISTS ${sub}`;
            })
            .setParameter('me', me.id)
            .orderBy('p.translationCount', 'ASC')
            .addOrderBy('RANDOM()')
            .limit(1)
            .getOne();

        if (!prompt) return null;
        if (prompt.kind === 'qa') {
            return {
                type: 'qa',
                promptId: prompt.id,
                category: prompt.category,
                faText: prompt.faText,
                faAnswer: prompt.faAnswer,
            };
        }
        return {
            type: 'statement',
            promptId: prompt.id,
            category: prompt.category,
            faText: prompt.faText,
        };
    }

    /**
     * A translation by someone else from the same region that still needs reviews.
     * Only native speakers review, and only their own variety: a Khormuji speaker
     * shouldn't down-vote a correct Shahniya form.
     */
    private async pickReview(me: Contributor): Promise<Task | null> {
        if (!me.isNative) return null;

        const translation = await this.translationRepo
            .createQueryBuilder('t')
            .innerJoinAndSelect('t.prompt', 'p')
            .innerJoin('t.contributor', 'c')
            .where('t.contributorId <> :me')
            .andWhere('c.region = :region')
            // Withdrawn work leaves every export, so don't spend reviewers' time on it.
            .andWhere('c.withdrawnAt IS NULL')
            .andWhere('t.reviewCount < :max')
            .andWhere((qb) => {
                const sub = qb
                    .subQuery()
                    .select('1')
                    .from(Review, 'r')
                    .where('r.translationId = t.id')
                    .andWhere('r.reviewerId = :me')
                    .getQuery();
                return `NOT EXISTS ${sub}`;
            })
            .setParameters({ me: me.id, region: me.region, max: MAX_REVIEWS_PER_TRANSLATION })
            .orderBy('t.reviewCount', 'ASC')
            .addOrderBy('RANDOM()')
            .limit(1)
            .getOne();

        if (!translation) return null;
        return {
            type: 'review',
            translationId: translation.id,
            kind: translation.prompt.kind,
            category: translation.prompt.category,
            faText: translation.prompt.faText,
            faAnswer: translation.prompt.faAnswer,
            text: translation.text,
            answerText: translation.answerText,
        };
    }
}
