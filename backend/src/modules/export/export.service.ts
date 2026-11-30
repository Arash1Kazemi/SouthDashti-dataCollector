import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { Contributor } from '../contributors/entities/contributor.entity';
import { Review } from '../reviews/entities/review.entity';
import { Translation } from '../translations/entities/translation.entity';
import {
    chatJsonl,
    curatedConversationsCsv,
    curatedSentencesCsv,
    curatedSpeakersCsv,
    ExportRow,
    pairsJsonl,
} from './export-format';

export const EXPORT_FORMATS = [
    'pairs',
    'chat',
    'curated-sentences',
    'curated-conversations',
    'curated-speakers',
] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportFile {
    filename: string;
    contentType: string;
    body: string;
}

@Injectable()
export class ExportService {
    constructor(private readonly dataSource: DataSource) {}

    async export(format: ExportFormat, region?: string): Promise<ExportFile> {
        const stamp = new Date().toISOString().slice(0, 10);
        const suffix = region ? `_${region}` : '';

        if (format === 'curated-speakers') {
            const speakers = await this.dataSource.getRepository(Contributor).find({
                where: {
                    withdrawnAt: IsNull(),
                    ...(region ? { region: region as Contributor['region'] } : {}),
                },
                order: { createdAt: 'ASC' },
            });
            return csv(`speakers${suffix}_${stamp}.csv`, curatedSpeakersCsv(speakers));
        }

        const rows = await this.loadRows(region);
        switch (format) {
            case 'pairs':
                return jsonl(`dashti_pairs${suffix}_${stamp}.jsonl`, pairsJsonl(rows));
            case 'chat':
                return jsonl(`dashti_chat${suffix}_${stamp}.jsonl`, chatJsonl(rows));
            case 'curated-sentences':
                return csv(`sentences${suffix}_${stamp}.csv`, curatedSentencesCsv(rows));
            case 'curated-conversations':
                return csv(`conversations${suffix}_${stamp}.csv`, curatedConversationsCsv(rows));
        }
    }

    private async loadRows(region?: string): Promise<ExportRow[]> {
        const qb = this.dataSource
            .getRepository(Translation)
            .createQueryBuilder('t')
            .innerJoinAndSelect('t.prompt', 'p')
            .innerJoinAndSelect('t.contributor', 'c')
            // Withdrawn contributors leave every export, with everything derived from their text.
            .where('c.withdrawnAt IS NULL')
            .orderBy('t.id', 'ASC');
        if (region) {
            qb.andWhere('c.region = :region', { region });
        }
        const translations = await qb.getMany();

        const edits = await this.dataSource
            .getRepository(Review)
            .createQueryBuilder('r')
            .innerJoin('r.reviewer', 'reviewer')
            .where("r.verdict = 'edit'")
            .andWhere('reviewer.withdrawnAt IS NULL')
            .orderBy('r.id', 'ASC')
            .getMany();
        const editsByTranslation = new Map<number, Review[]>();
        for (const e of edits) {
            const list = editsByTranslation.get(e.translationId) ?? [];
            list.push(e);
            editsByTranslation.set(e.translationId, list);
        }

        return translations.map((t) => ({
            translationId: t.id,
            promptId: t.promptId,
            kind: t.prompt.kind,
            category: t.prompt.category,
            faText: t.prompt.faText,
            faAnswer: t.prompt.faAnswer,
            text: t.text,
            answerText: t.answerText,
            upVotes: t.upVotes,
            downVotes: t.downVotes,
            reviewCount: t.reviewCount,
            createdAt: t.createdAt,
            contributorId: t.contributorId,
            region: t.contributor.region,
            isNative: t.contributor.isNative,
            ageRange: t.contributor.ageRange,
            consentAt: t.contributor.consentAt,
            edits: (editsByTranslation.get(t.id) ?? []).map((e) => ({
                reviewId: e.id,
                reviewerId: e.reviewerId,
                editedText: e.editedText,
                editedAnswerText: e.editedAnswerText,
            })),
        }));
    }
}

function csv(filename: string, body: string): ExportFile {
    return { filename, contentType: 'text/csv; charset=utf-8', body };
}

function jsonl(filename: string, body: string): ExportFile {
    return { filename, contentType: 'application/x-ndjson; charset=utf-8', body };
}
