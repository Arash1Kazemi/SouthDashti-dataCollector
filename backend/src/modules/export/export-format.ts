/**
 * Pure formatting for the training-data exports, kept free of Nest/TypeORM so it
 * can be unit-tested. The curated-* CSV columns match
 * South-Dashti-dialect/data/curated/{sentences,conversations,speakers}.csv, plus an explicit
 * `role` column on conversations. backend/test/fixtures/curated-v1/ is the shared fixture: the
 * training repo runs its real validator and builder on the same files.
 */

import { CONSENT_SCOPE, type ConsentVersion } from '../../core/common/constants';

export interface ExportRow {
    translationId: number;
    promptId: number;
    kind: 'statement' | 'qa';
    category: string;
    faText: string;
    faAnswer: string | null;
    text: string;
    answerText: string | null;
    upVotes: number;
    downVotes: number;
    reviewCount: number;
    createdAt: Date;
    contributorId: string;
    region: string;
    isNative: boolean;
    ageRange: string;
    consentAt: Date;
    edits: {
        reviewId: number;
        reviewerId: string;
        editedText: string;
        editedAnswerText: string | null;
    }[];
}

/** Source values in the training repo's vocabulary: text a contributor wrote, and a reviewer's correction. */
export const SOURCE = 'web_collector';
export const EDIT_SOURCE = 'web_peer_edit';

/** Stable, non-reversible id for a contributor in exported files. */
export function speakerId(contributorId: string): string {
    return `web-${contributorId.replace(/-/g, '').slice(0, 10)}`;
}

/** A translation counts as verified once a same-region native speaker approved it and nobody objected. */
export function isVerified(row: Pick<ExportRow, 'upVotes' | 'downVotes'>): boolean {
    return row.upVotes >= 1 && row.downVotes === 0;
}

export type CsvValue = string | number | boolean | Date | null | undefined;

export function csvCell(value: CsvValue): string {
    if (value === null || value === undefined) return '';
    const s = value instanceof Date ? value.toISOString() : String(value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV with a UTF-8 BOM, like the curated files (Excel then opens Persian text correctly). */
export function toCsv(header: string[], rows: CsvValue[][]): string {
    const lines = [header, ...rows].map((r) => r.map(csvCell).join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function toJsonl(items: object[]): string {
    return items.map((i) => JSON.stringify(i)).join('\n') + (items.length ? '\n' : '');
}

function meta(row: ExportRow) {
    return {
        category: row.category,
        region: row.region,
        native: row.isNative,
        age_range: row.ageRange,
        speaker_id: speakerId(row.contributorId),
        up: row.upVotes,
        down: row.downVotes,
        reviews: row.reviewCount,
        verified: isVerified(row),
        identical_to_source: row.text === row.faText,
    };
}

/** Persian → Dashti parallel pairs, one per line. Peer edits become their own lines. */
export function pairsJsonl(rows: ExportRow[]): string {
    const out: object[] = [];
    for (const row of rows) {
        out.push({
            id: `t${row.translationId}`,
            prompt_id: row.promptId,
            kind: row.kind,
            fa: row.faText,
            dashti: row.text,
            fa_answer: row.faAnswer,
            dashti_answer: row.answerText,
            source: 'contributor',
            ...meta(row),
        });
        for (const edit of row.edits) {
            out.push({
                id: `t${row.translationId}-e${edit.reviewId}`,
                prompt_id: row.promptId,
                kind: row.kind,
                fa: row.faText,
                dashti: edit.editedText,
                fa_answer: row.faAnswer,
                dashti_answer: edit.editedAnswerText,
                source: 'peer_edit',
                edit_of: `t${row.translationId}`,
                ...meta(row),
                speaker_id: speakerId(edit.reviewerId),
            });
        }
    }
    return toJsonl(out);
}

/** Dashti Q&A as chat turns for SFT. Down-voted originals are dropped when an edit exists. */
export function chatJsonl(rows: ExportRow[]): string {
    const out: object[] = [];
    for (const row of rows.filter((r) => r.kind === 'qa' && r.answerText)) {
        const keepOriginal = row.downVotes === 0 || row.edits.length === 0;
        if (keepOriginal) {
            out.push({
                id: `t${row.translationId}`,
                messages: [
                    { role: 'user', content: row.text },
                    { role: 'assistant', content: row.answerText },
                ],
                source: 'contributor',
                ...meta(row),
            });
        }
        for (const edit of row.edits) {
            if (!edit.editedAnswerText) continue;
            out.push({
                id: `t${row.translationId}-e${edit.reviewId}`,
                messages: [
                    { role: 'user', content: edit.editedText },
                    { role: 'assistant', content: edit.editedAnswerText },
                ],
                source: 'peer_edit',
                ...meta(row),
                speaker_id: speakerId(edit.reviewerId),
            });
        }
    }
    return toJsonl(out);
}

const SENTENCE_HEADER = [
    'id',
    'dashti',
    'persian',
    'speaker_id',
    'village',
    'audio_file',
    'source',
    'verified',
    'notes',
];

/** curated/sentences.csv: every statement, plus each Q&A question and answer as its own sentence. */
export function curatedSentencesCsv(rows: ExportRow[]): string {
    const out: CsvValue[][] = [];
    const yesNo = (v: boolean) => (v ? 'yes' : 'no');
    for (const row of rows) {
        const speaker = speakerId(row.contributorId);
        const verified = yesNo(isVerified(row));
        const note = `category=${row.category}; up=${row.upVotes}; down=${row.downVotes}`;
        if (row.kind === 'statement') {
            out.push([
                `web-t${row.translationId}`,
                row.text,
                row.faText,
                speaker,
                row.region,
                '',
                SOURCE,
                verified,
                note,
            ]);
        } else {
            out.push([
                `web-t${row.translationId}-q`,
                row.text,
                row.faText,
                speaker,
                row.region,
                '',
                SOURCE,
                verified,
                note,
            ]);
            out.push([
                `web-t${row.translationId}-a`,
                row.answerText,
                row.faAnswer,
                speaker,
                row.region,
                '',
                SOURCE,
                verified,
                note,
            ]);
        }
        for (const edit of row.edits) {
            const editSpeaker = speakerId(edit.reviewerId);
            const editNote = `peer edit of web-t${row.translationId}; category=${row.category}`;
            if (row.kind === 'statement') {
                out.push([
                    `web-t${row.translationId}-e${edit.reviewId}`,
                    edit.editedText,
                    row.faText,
                    editSpeaker,
                    row.region,
                    '',
                    EDIT_SOURCE,
                    'no',
                    editNote,
                ]);
            } else {
                out.push([
                    `web-t${row.translationId}-e${edit.reviewId}-q`,
                    edit.editedText,
                    row.faText,
                    editSpeaker,
                    row.region,
                    '',
                    EDIT_SOURCE,
                    'no',
                    editNote,
                ]);
                if (edit.editedAnswerText) {
                    out.push([
                        `web-t${row.translationId}-e${edit.reviewId}-a`,
                        edit.editedAnswerText,
                        row.faAnswer,
                        editSpeaker,
                        row.region,
                        '',
                        EDIT_SOURCE,
                        'no',
                        editNote,
                    ]);
                }
            }
        }
    }
    return toCsv(SENTENCE_HEADER, out);
}

const CONVERSATION_HEADER = [
    'conversation_id',
    'turn_index',
    'speaker_id',
    'dashti',
    'persian',
    'topic',
    'village',
    'audio_file',
    'source',
    'verified',
    'notes',
    'role',
];

/**
 * curated/conversations.csv: each Q&A translation as a two-turn conversation. The same
 * contributor wrote both turns, so `role` says which turn is the user's and which the
 * assistant's; the builder must not merge them just because the speaker_id repeats.
 */
export function curatedConversationsCsv(rows: ExportRow[]): string {
    const out: CsvValue[][] = [];
    for (const row of rows.filter((r) => r.kind === 'qa')) {
        const id = `web-t${row.translationId}`;
        const speaker = speakerId(row.contributorId);
        const verified = isVerified(row) ? 'yes' : 'no';
        const note = `up=${row.upVotes}; down=${row.downVotes}`;
        out.push([
            id,
            0,
            speaker,
            row.text,
            row.faText,
            row.category,
            row.region,
            '',
            SOURCE,
            verified,
            note,
            'user',
        ]);
        out.push([
            id,
            1,
            speaker,
            row.answerText,
            row.faAnswer,
            row.category,
            row.region,
            '',
            SOURCE,
            verified,
            note,
            'assistant',
        ]);
    }
    return toCsv(CONVERSATION_HEADER, out);
}

const SPEAKER_HEADER = [
    'speaker_id',
    'gender',
    'age_range',
    'village',
    'native_dashti',
    'consent_given',
    'consent_date',
    'consent_scope',
    'notes',
];

export interface SpeakerRow {
    id: string;
    ageRange: string;
    region: string;
    isNative: boolean;
    consentAt: Date;
    consentVersion: string | null;
}

/** Training scope the recorded notice supports; empty when no notice was recorded. */
export function consentScope(version: string | null): string {
    return version && version in CONSENT_SCOPE ? CONSENT_SCOPE[version as ConsentVersion] : '';
}

/**
 * curated/speakers.csv. Gender is not collected. A contributor without a recorded notice
 * version gets an empty consent_scope, which the training repo treats as "no training".
 */
export function curatedSpeakersCsv(speakers: SpeakerRow[]): string {
    return toCsv(
        SPEAKER_HEADER,
        speakers.map((s) => [
            speakerId(s.id),
            '',
            s.ageRange,
            s.region,
            s.isNative ? 'yes' : 'no',
            'yes',
            s.consentAt.toISOString().slice(0, 10),
            consentScope(s.consentVersion),
            s.consentVersion ? `${SOURCE}; consent_version=${s.consentVersion}` : SOURCE,
        ]),
    );
}
