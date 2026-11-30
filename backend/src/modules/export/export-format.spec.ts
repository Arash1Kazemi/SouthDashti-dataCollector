import {
    chatJsonl,
    csvCell,
    curatedConversationsCsv,
    curatedSentencesCsv,
    curatedSpeakersCsv,
    ExportRow,
    isVerified,
    pairsJsonl,
    speakerId,
} from './export-format';

// Placeholder strings only: these tests check structure, not Dashti.
function row(overrides: Partial<ExportRow> = {}): ExportRow {
    return {
        translationId: 7,
        promptId: 3,
        kind: 'statement',
        category: 'daily',
        faText: 'FA-SOURCE',
        faAnswer: null,
        text: 'DASHTI-TEXT',
        answerText: null,
        upVotes: 0,
        downVotes: 0,
        reviewCount: 0,
        createdAt: new Date('2026-11-01T10:00:00Z'),
        contributorId: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
        region: 'shahniya',
        isNative: true,
        ageRange: '18-30',
        consentAt: new Date('2026-11-01T09:00:00Z'),
        edits: [],
        ...overrides,
    };
}

const parseLines = (s: string) =>
    s
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as Record<string, unknown>);

describe('export-format', () => {
    it('speakerId is stable and does not expose the full uuid', () => {
        const id = speakerId('0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0');
        expect(id).toBe('web-0f1e2d3c4b');
    });

    it('isVerified needs an up vote and no down votes', () => {
        expect(isVerified({ upVotes: 0, downVotes: 0 })).toBe(false);
        expect(isVerified({ upVotes: 1, downVotes: 0 })).toBe(true);
        expect(isVerified({ upVotes: 2, downVotes: 1 })).toBe(false);
    });

    it('csvCell quotes commas, quotes and newlines', () => {
        expect(csvCell('plain')).toBe('plain');
        expect(csvCell('a,b')).toBe('"a,b"');
        expect(csvCell('say "hi"')).toBe('"say ""hi"""');
        expect(csvCell('a\nb')).toBe('"a\nb"');
        expect(csvCell(null)).toBe('');
    });

    it('pairsJsonl emits the original and each peer edit', () => {
        const lines = parseLines(
            pairsJsonl([
                row({
                    downVotes: 1,
                    edits: [
                        {
                            reviewId: 9,
                            reviewerId: 'aaaaaaaa-0000-0000-0000-000000000000',
                            editedText: 'EDITED',
                            editedAnswerText: null,
                        },
                    ],
                }),
            ]),
        );
        expect(lines).toHaveLength(2);
        expect(lines[0]).toMatchObject({
            id: 't7',
            fa: 'FA-SOURCE',
            dashti: 'DASHTI-TEXT',
            source: 'contributor',
            region: 'shahniya',
        });
        expect(lines[1]).toMatchObject({
            id: 't7-e9',
            dashti: 'EDITED',
            source: 'peer_edit',
            edit_of: 't7',
            speaker_id: 'web-aaaaaaaa00',
        });
    });

    it('chatJsonl only includes qa and drops a down-voted original that has an edit', () => {
        const qa = row({ kind: 'qa', faAnswer: 'FA-ANSWER', answerText: 'DASHTI-ANSWER' });
        const corrected = row({
            translationId: 8,
            kind: 'qa',
            faAnswer: 'FA-ANSWER',
            answerText: 'BAD',
            downVotes: 1,
            edits: [
                {
                    reviewId: 1,
                    reviewerId: qa.contributorId,
                    editedText: 'Q2',
                    editedAnswerText: 'A2',
                },
            ],
        });
        const lines = parseLines(chatJsonl([row(), qa, corrected]));
        expect(lines.map((l) => l.id)).toEqual(['t7', 't8-e1']);
        expect(lines[0].messages).toEqual([
            { role: 'user', content: 'DASHTI-TEXT' },
            { role: 'assistant', content: 'DASHTI-ANSWER' },
        ]);
    });

    it('curated CSVs use the ML repo headers and a BOM', () => {
        const sentences = curatedSentencesCsv([row()]);
        expect(
            sentences.startsWith(
                '\uFEFFid,dashti,persian,speaker_id,village,audio_file,source,verified,notes\r\n',
            ),
        ).toBe(true);
        expect(sentences).toContain(
            'web-t7,DASHTI-TEXT,FA-SOURCE,web-0f1e2d3c4b,shahniya,,web_collector,no,',
        );

        const conv = curatedConversationsCsv([
            row({ kind: 'qa', faAnswer: 'FA-A', answerText: 'D-A' }),
        ]);
        expect(conv).toContain(
            'conversation_id,turn_index,speaker_id,dashti,persian,topic,village,audio_file,source,verified,notes',
        );
        expect(conv).toContain('web-t7,0,');
        expect(conv).toContain('web-t7,1,');

        const speakers = curatedSpeakersCsv([
            {
                id: row().contributorId,
                ageRange: '31-50',
                region: 'bordkhun',
                isNative: true,
                consentAt: new Date('2026-11-02T00:00:00Z'),
                consentVersion: 'v1',
            },
        ]);
        expect(speakers).toContain(
            'web-0f1e2d3c4b,,31-50,bordkhun,yes,yes,2026-11-02,train_publish,web_collector; consent_version=v1',
        );
    });

    it('a speaker without a recorded notice gets no training scope', () => {
        const speakers = curatedSpeakersCsv([
            {
                id: row().contributorId,
                ageRange: '31-50',
                region: 'bordkhun',
                isNative: true,
                consentAt: new Date('2026-11-02T00:00:00Z'),
                consentVersion: null,
            },
        ]);
        expect(speakers).toContain(
            'web-0f1e2d3c4b,,31-50,bordkhun,yes,yes,2026-11-02,,web_collector',
        );
    });

    it('conversation turns carry explicit roles, even with one speaker', () => {
        const conv = curatedConversationsCsv([
            row({ kind: 'qa', faAnswer: 'FA-A', answerText: 'D-A' }),
        ]);
        const lines = conv.trim().split('\r\n');
        expect(lines[0].endsWith(',notes,role')).toBe(true);
        expect(lines[1].startsWith('web-t7,0,web-0f1e2d3c4b,')).toBe(true);
        expect(lines[1].endsWith(',user')).toBe(true);
        expect(lines[2].startsWith('web-t7,1,web-0f1e2d3c4b,')).toBe(true);
        expect(lines[2].endsWith(',assistant')).toBe(true);
    });

    it('peer edits are marked with their own source', () => {
        const edited = row({
            edits: [
                {
                    reviewId: 4,
                    reviewerId: row().contributorId,
                    editedText: 'E',
                    editedAnswerText: null,
                },
            ],
        });
        expect(curatedSentencesCsv([edited])).toContain(
            'web-t7-e4,E,FA-SOURCE,web-0f1e2d3c4b,shahniya,,web_peer_edit,no,',
        );
    });
});
