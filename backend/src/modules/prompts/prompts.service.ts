import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ImportPromptsDto } from './dto/import-prompts.dto';
import { Prompt } from './entities/prompt.entity';
import { importPrompts, ImportResult } from './prompt-import';

export interface FlaggedPrompt {
    id: number;
    kind: string;
    faText: string;
    faAnswer: string | null;
    category: string;
    isActive: boolean;
    translationCount: number;
    unnatural: number;
    skipped: number;
}

@Injectable()
export class PromptsService {
    constructor(
        @InjectRepository(Prompt)
        private readonly promptRepo: Repository<Prompt>,
        private readonly dataSource: DataSource,
    ) {}

    import(dto: ImportPromptsDto): Promise<ImportResult> {
        return this.dataSource.transaction((manager) => importPrompts(manager, dto));
    }

    /** Prompts speakers marked unnatural or skipped most: candidates for rewording or deactivating. */
    async flagged(limit = 100): Promise<FlaggedPrompt[]> {
        const rows = await this.dataSource.query<Record<string, unknown>[]>(
            `SELECT p.id, p.kind, p."faText", p."faAnswer", p.category, p."isActive", p."translationCount",
                    count(*) FILTER (WHERE s.reason = 'unnatural') AS unnatural,
                    count(*) FILTER (WHERE s.reason = 'skip') AS skipped
             FROM prompts p
             JOIN skips s ON s."promptId" = p.id
             GROUP BY p.id
             ORDER BY unnatural DESC, skipped DESC
             LIMIT $1`,
            [limit],
        );
        return rows.map((r) => ({
            id: Number(r.id),
            kind: r.kind as string,
            faText: r.faText as string,
            faAnswer: r.faAnswer as string | null,
            category: r.category as string,
            isActive: r.isActive as boolean,
            translationCount: Number(r.translationCount),
            unnatural: Number(r.unnatural),
            skipped: Number(r.skipped),
        }));
    }

    async setActive(id: number, isActive: boolean): Promise<Prompt> {
        const prompt = await this.promptRepo.findOne({ where: { id } });
        if (!prompt) {
            throw new NotFoundException(`Prompt ${id} not found`);
        }
        prompt.isActive = isActive;
        return this.promptRepo.save(prompt);
    }
}
