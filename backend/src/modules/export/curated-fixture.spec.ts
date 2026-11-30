import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import {
    curatedConversationsCsv,
    curatedSentencesCsv,
    curatedSpeakersCsv,
    ExportRow,
    SpeakerRow,
} from './export-format';

/**
 * The fixture shared with the training repo (South-Dashti-dialect tests/fixtures/web_collector_v1/).
 * This test fails when the exporter's output for these records changes. Regenerate with
 * `UPDATE_FIXTURES=1 npx jest curated-fixture`, then copy the three CSVs to the training repo
 * and run its tests there. The Dashti fields are placeholders, never real Dashti.
 */
const FIXTURE_DIR = join(__dirname, '..', '..', '..', 'test', 'fixtures', 'curated-v1');

const AUTHOR = 'a1a1a1a1-0000-4000-8000-000000000001'; // consenting (v1), Shahniya
const REVIEWER = 'b2b2b2b2-0000-4000-8000-000000000002'; // consenting (v1), Shahniya, reviews only
const NO_NOTICE = 'd4d4d4d4-0000-4000-8000-000000000004'; // joined before notice versions: not trainable

const speakers: SpeakerRow[] = [
    {
        id: AUTHOR,
        ageRange: '51+',
        region: 'shahniya',
        isNative: true,
        consentAt: new Date('2026-11-20T08:00:00Z'),
        consentVersion: 'v1',
    },
    {
        id: REVIEWER,
        ageRange: '31-50',
        region: 'shahniya',
        isNative: true,
        consentAt: new Date('2026-11-20T09:00:00Z'),
        consentVersion: 'v1',
    },
    {
        id: NO_NOTICE,
        ageRange: '31-50',
        region: 'bordkhun',
        isNative: true,
        consentAt: new Date('2026-11-10T09:00:00Z'),
        consentVersion: null,
    },
];

function row(
    r: Partial<ExportRow> & Pick<ExportRow, 'translationId' | 'contributorId'>,
): ExportRow {
    return {
        promptId: r.translationId,
        kind: 'statement',
        category: 'daily',
        faText: '',
        faAnswer: null,
        text: '',
        answerText: null,
        upVotes: 0,
        downVotes: 0,
        reviewCount: 0,
        createdAt: new Date('2026-11-21T10:00:00Z'),
        region: 'shahniya',
        isNative: true,
        ageRange: '51+',
        consentAt: new Date('2026-11-20T08:00:00Z'),
        edits: [],
        ...r,
    };
}

const rows: ExportRow[] = [
    // An approved statement: one up vote from REVIEWER.
    row({
        translationId: 1,
        contributorId: AUTHOR,
        faText: 'در رو باز کن، مهمون اومده.',
        text: 'جای‌نگهدار دشتی یک',
        upVotes: 1,
        reviewCount: 1,
    }),
    // An approved Q&A: the same contributor translated both turns.
    row({
        translationId: 2,
        contributorId: AUTHOR,
        kind: 'qa',
        category: 'market',
        faText: 'نون تازه دارید؟',
        faAnswer: 'آره، همین الان از تنور دراومده.',
        text: 'جای‌نگهدار دشتی پرسش',
        answerText: 'جای‌نگهدار دشتی پاسخ',
        upVotes: 1,
        reviewCount: 1,
    }),
    // A statement from a contributor with no recorded notice: the training repo must exclude it.
    row({
        translationId: 3,
        contributorId: NO_NOTICE,
        region: 'bordkhun',
        ageRange: '31-50',
        faText: 'من هر روز صبح نون می‌خرم.',
        text: 'جای‌نگهدار دشتی سه',
    }),
];

const files: Record<string, string> = {
    'sentences.csv': curatedSentencesCsv(rows),
    'conversations.csv': curatedConversationsCsv(rows),
    'speakers.csv': curatedSpeakersCsv(speakers),
};

describe('curated-v1 fixture shared with the training repo', () => {
    if (process.env.UPDATE_FIXTURES === '1') {
        for (const [name, body] of Object.entries(files)) {
            writeFileSync(join(FIXTURE_DIR, name), body, 'utf8');
        }
    }

    it.each(Object.keys(files))('%s matches the checked-in fixture', (name) => {
        expect(files[name]).toBe(readFileSync(join(FIXTURE_DIR, name), 'utf8'));
    });
});
