/**
 * Loads data/sentences.json into the prompts table. Safe to re-run: only new
 * prompts are added, existing ones (and their counts) are untouched.
 *
 *   npm run seed                    (dev, ts-node)
 *   node dist/seed.js [path]        (production image; the deploy runs this after migrations)
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { AppDataSource } from './data-source';
import { importPrompts, PromptBank } from './modules/prompts/prompt-import';

async function main() {
    const path = process.argv[2] ?? join(__dirname, '..', 'data', 'sentences.json');
    const bank = JSON.parse(readFileSync(path, 'utf-8')) as PromptBank;

    await AppDataSource.initialize();
    try {
        const result = await AppDataSource.transaction((manager) => importPrompts(manager, bank));
        console.log(
            `Seed: ${result.added} prompts added, ${result.skipped} already present (${path})`,
        );
    } finally {
        await AppDataSource.destroy();
    }
}

main().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
