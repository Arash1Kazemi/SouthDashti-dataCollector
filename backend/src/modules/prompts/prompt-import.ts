import { EntityManager } from 'typeorm';
import { normalizeText } from '../../core/common/text';
import { Prompt } from './entities/prompt.entity';

/** Shape of data/sentences.json (and of the admin import endpoint body). */
export interface PromptBank {
    statements?: { fa: string; category?: string }[];
    qa?: { q: string; a: string; category?: string }[];
}

export interface ImportResult {
    added: number;
    skipped: number;
}

/**
 * Inserts prompts that aren't in the table yet. Safe to re-run: existing prompts
 * (same kind + Persian text) are left untouched, so their counts are kept.
 */
export async function importPrompts(
    manager: EntityManager,
    bank: PromptBank,
): Promise<ImportResult> {
    const rows: Partial<Prompt>[] = [
        ...(bank.statements ?? []).map((s) => ({
            kind: 'statement' as const,
            faText: normalizeText(s.fa),
            faAnswer: null,
            category: s.category?.trim() || 'general',
        })),
        ...(bank.qa ?? []).map((p) => ({
            kind: 'qa' as const,
            faText: normalizeText(p.q),
            faAnswer: normalizeText(p.a),
            category: p.category?.trim() || 'general',
        })),
    ].filter((r) => r.faText && (r.kind === 'statement' || r.faAnswer));

    let added = 0;
    for (let i = 0; i < rows.length; i += 500) {
        const result = await manager
            .createQueryBuilder()
            .insert()
            .into(Prompt)
            .values(rows.slice(i, i + 500))
            .orIgnore()
            .returning(['id'])
            .execute();
        added += (result.raw as unknown[]).length;
    }
    return { added, skipped: rows.length - added };
}
