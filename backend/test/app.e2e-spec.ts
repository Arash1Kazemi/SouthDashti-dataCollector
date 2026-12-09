/**
 * End-to-end flow against a real, migrated and seeded Postgres (DB_* env vars).
 * CI gives it a fresh database; locally point DB_NAME at a throwaway database.
 * Texts are placeholders, never Dashti.
 */
import { ClassSerializerInterceptor, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Review } from '../src/modules/reviews/entities/review.entity';
import { Translation } from '../src/modules/translations/entities/translation.entity';

const ADMIN_KEY = 'e2e-admin-key';
const run = Math.random().toString(36).slice(2, 8);

describe('Dashti collector (e2e)', () => {
    let app: INestApplication;
    const http = () => request(app.getHttpServer());

    async function join(region: string, isNative = true, consentVersion?: string): Promise<string> {
        const res = await http()
            .post('/api/contributors')
            .send({
                nickname: `e2e-${region}-${run}`,
                region,
                isNative,
                consent: true,
                ...(consentVersion ? { consentVersion } : {}),
            })
            .expect(201);
        expect(res.body.contributor.tokenHash).toBeUndefined();
        return res.body.token as string;
    }

    beforeAll(async () => {
        process.env.ADMIN_API_KEY = ADMIN_KEY;
        process.env.THROTTLE_DISABLED = 'true';
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.setGlobalPrefix('api');
        app.useGlobalPipes(
            new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
        );
        app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    it('health answers', async () => {
        await http().get('/api/health').expect(200, { status: 'ok' });
    });

    it('rejects sign-up without consent or with an unknown region', async () => {
        const base = { nickname: 'x', region: 'shahniya', isNative: true };
        await http()
            .post('/api/contributors')
            .send({ ...base, consent: false })
            .expect(400);
        await http()
            .post('/api/contributors')
            .send({ ...base, region: 'tehran', consent: true })
            .expect(400);
    });

    it('accepts Dayyer as a region and ignores the age an old page still sends', async () => {
        const res = await http()
            .post('/api/contributors')
            .send({
                nickname: `e2e-old-page-${run}`,
                region: 'dayyer',
                isNative: true,
                ageRange: '18-30',
                consent: true,
            })
            .expect(201);
        expect(res.body.contributor.region).toBe('dayyer');
        expect(res.body.contributor.ageRange).toBeUndefined();
    });

    it('no longer accepts general Dashti as a region', async () => {
        await http()
            .post('/api/contributors')
            .send({
                nickname: `e2e-dashti-${run}`,
                region: 'dashti',
                isNative: true,
                consent: true,
            })
            .expect(400);
    });

    it('requires a contributor token for tasks', async () => {
        await http().get('/api/tasks/next').expect(401);
        await http().get('/api/tasks/next').set('x-contributor-token', 'nope').expect(401);
    });

    it('runs the translate → review → export flow', async () => {
        const author = await join('shahniya');
        const reviewer = await join('shahniya');
        const otherRegion = await join('khormuj');
        const nonNative = await join('shahniya', false);
        const as = (token: string) => ({ 'x-contributor-token': token });

        // Statement
        const st = await http().get('/api/tasks/next?type=statement').set(as(author)).expect(200);
        expect(st.body.type).toBe('statement');
        const stTr = await http()
            .post('/api/translations')
            .set(as(author))
            .send({ promptId: st.body.promptId, text: `  STATEMENT  ${run} ` })
            .expect(201);
        expect(stTr.body.text).toBe(`STATEMENT ${run}`);
        await http()
            .post('/api/translations')
            .set(as(author))
            .send({ promptId: st.body.promptId, text: 'again' })
            .expect(409);

        // Q&A: the answer is required
        const qa = await http().get('/api/tasks/next?type=qa').set(as(author)).expect(200);
        expect(qa.body.type).toBe('qa');
        expect(qa.body.faAnswer).toBeTruthy();
        await http()
            .post('/api/translations')
            .set(as(author))
            .send({ promptId: qa.body.promptId, text: 'Q' })
            .expect(400);
        const qaTr = await http()
            .post('/api/translations')
            .set(as(author))
            .send({
                promptId: qa.body.promptId,
                text: `QUESTION ${run}`,
                answerText: `ANSWER ${run}`,
            })
            .expect(201);

        // Skip
        const next = await http().get('/api/tasks/next?type=statement').set(as(author)).expect(200);
        expect(next.body.promptId).not.toBe(st.body.promptId);
        await http()
            .post('/api/skips')
            .set(as(author))
            .send({ promptId: next.body.promptId, reason: 'unnatural' })
            .expect(201);

        // Review rules
        await http()
            .post('/api/reviews')
            .set(as(author))
            .send({ translationId: stTr.body.id, verdict: 'up' })
            .expect(403);
        await http()
            .post('/api/reviews')
            .set(as(otherRegion))
            .send({ translationId: stTr.body.id, verdict: 'up' })
            .expect(403);
        await http()
            .post('/api/reviews')
            .set(as(nonNative))
            .send({ translationId: stTr.body.id, verdict: 'up' })
            .expect(403);
        const nn = await http().get('/api/tasks/next?type=review').set(as(nonNative)).expect(200);
        expect(nn.body.type).toBe('done');
        await http()
            .post('/api/reviews')
            .set(as(reviewer))
            .send({ translationId: stTr.body.id, verdict: 'edit' })
            .expect(400);

        const rv = await http().get('/api/tasks/next?type=review').set(as(reviewer)).expect(200);
        expect(rv.body.type).toBe('review');

        await http()
            .post('/api/reviews')
            .set(as(reviewer))
            .send({ translationId: stTr.body.id, verdict: 'up' })
            .expect(201);
        await http()
            .post('/api/reviews')
            .set(as(reviewer))
            .send({ translationId: stTr.body.id, verdict: 'down' })
            .expect(409);
        await http()
            .post('/api/reviews')
            .set(as(reviewer))
            .send({
                translationId: qaTr.body.id,
                verdict: 'edit',
                editedText: `QFIX ${run}`,
                editedAnswerText: `AFIX ${run}`,
            })
            .expect(201);

        const me = await http().get('/api/contributors/me').set(as(author)).expect(200);
        expect(me.body.progress).toEqual({ translations: 2, reviews: 0, skips: 1 });

        // Admin decisions apply to the submitted text and count once, independently of peer votes.
        const admin = { 'x-admin-key': ADMIN_KEY };
        const adminReviews = '/api/admin/reviews';
        const qaReview = `${adminReviews}/${qaTr.body.id}`;
        await http().get(adminReviews).expect(401);
        await http().patch(qaReview).set(as(reviewer)).send({ verdict: 'approved' }).expect(401);
        await http().patch(qaReview).set(admin).send({ verdict: 'up' }).expect(400);
        const pendingUrl = `${adminReviews}?after=${stTr.body.id}`;
        const pending = await http().get(pendingUrl).set(admin).expect(200);
        expect(pending.body.items).toEqual([
            {
                id: qaTr.body.id,
                faText: qa.body.faText,
                faAnswer: qa.body.faAnswer,
                text: `QUESTION ${run}`,
                answerText: `ANSWER ${run}`,
                region: 'shahniya',
                verdict: null,
            },
        ]);
        const currentReviewCount = async () =>
            (await http().get('/api/stats').expect(200)).body.reviews;
        const earlierReviewCount = await currentReviewCount();
        await http().patch(qaReview).set(admin).send({ verdict: 'approved' }).expect(200);
        await http().patch(qaReview).set(admin).send({ verdict: 'approved' }).expect(200);
        const remaining = await http().get(pendingUrl).set(admin).expect(200);
        expect(remaining.body.items).toEqual([]);
        await http().patch(qaReview).set(admin).send({ verdict: 'rejected' }).expect(200);
        const reviewed = await http().get(`${pendingUrl}&status=reviewed`).set(admin).expect(200);
        expect(reviewed.body.items).toEqual([{ ...pending.body.items[0], verdict: 'rejected' }]);
        expect(await currentReviewCount()).toBe(earlierReviewCount + 1);
        const storedQa = await app
            .get(DataSource)
            .getRepository(Translation)
            .findOneByOrFail({ id: qaTr.body.id });
        expect(storedQa).toMatchObject({ reviewCount: 1, upVotes: 0, downVotes: 1 });

        // Admin
        await http().get('/api/admin/export?format=pairs').expect(401);
        await http().get('/api/admin/export?format=pairs').set('x-admin-key', 'wrong').expect(401);
        await http()
            .get('/api/admin/export?format=bogus')
            .set('x-admin-key', ADMIN_KEY)
            .expect(400);

        const pairs = await http()
            .get('/api/admin/export?format=pairs')
            .set('x-admin-key', ADMIN_KEY)
            .expect(200);
        const lines = pairs.text
            .trim()
            .split('\n')
            .map((l) => JSON.parse(l));
        const mine = lines.find((l) => l.id === `t${stTr.body.id}`);
        expect(mine).toMatchObject({
            dashti: `STATEMENT ${run}`,
            region: 'shahniya',
            up: 1,
            verified: true,
        });
        expect(lines.find((l) => l.id.startsWith(`t${qaTr.body.id}-e`))).toMatchObject({
            dashti: `QFIX ${run}`,
            source: 'peer_edit',
        });

        const chat = await http()
            .get('/api/admin/export?format=chat')
            .set('x-admin-key', ADMIN_KEY)
            .expect(200);
        expect(chat.text).toContain(`AFIX ${run}`);
        expect(chat.text).not.toContain(`ANSWER ${run}`);

        for (const format of ['curated-sentences', 'curated-conversations', 'curated-speakers']) {
            const res = await http()
                .get(`/api/admin/export?format=${format}&region=shahniya`)
                .set('x-admin-key', ADMIN_KEY)
                .expect(200);
            expect(res.headers['content-type']).toContain('text/csv');
        }

        const flagged = await http()
            .get('/api/admin/prompts/flagged')
            .set('x-admin-key', ADMIN_KEY)
            .expect(200);
        expect(flagged.body.some((p: { id: number }) => p.id === next.body.promptId)).toBe(true);
    });

    it('keeps verbatim text and consent versions, and withdrawal empties the exports', async () => {
        const as = (token: string) => ({ 'x-contributor-token': token });
        const admin = { 'x-admin-key': ADMIN_KEY };
        const db = app.get(DataSource);

        await http()
            .post('/api/contributors')
            .send({
                nickname: 'x',
                region: 'shahniya',
                isNative: true,
                consent: true,
                consentVersion: 'v9',
            })
            .expect(400);

        const author = await join('bordkhun', true, 'v1');
        const reviewer = await join('bordkhun', true, 'v1');
        const legacy = await join('bordkhun');

        // Arabic yeh/kaf, a zero-width space and extra spaces: the raw column keeps them all.
        const ch = (...codes: number[]) => String.fromCharCode(...codes);
        // Arabic yeh + kaf, Persian yeh + kaf, zero-width space.
        const [arYeKaf, faYeKaf, zwsp] = [ch(0x64a, 0x643), ch(0x6cc, 0x6a9), ch(0x200b)];
        const raw = `  ${arYeKaf}  RAW-${run}${zwsp} `;
        const st = await http().get('/api/tasks/next?type=statement').set(as(author)).expect(200);
        const tr = await http()
            .post('/api/translations')
            .set(as(author))
            .send({ promptId: st.body.promptId, text: raw })
            .expect(201);
        const stored = await db.getRepository(Translation).findOneByOrFail({ id: tr.body.id });
        expect(stored.textRaw).toBe(raw);
        expect(stored.text).toBe(`${faYeKaf} RAW-${run}`);
        expect(stored.normalizationVersion).toBe(1);

        // Blank after normalization is still rejected.
        const st2 = await http().get('/api/tasks/next?type=statement').set(as(author)).expect(200);
        await http()
            .post('/api/translations')
            .set(as(author))
            .send({ promptId: st2.body.promptId, text: ` ${zwsp} ` })
            .expect(400);

        const editRaw = `EDIT  ${run} `;
        const rv = await http()
            .post('/api/reviews')
            .set(as(reviewer))
            .send({ translationId: tr.body.id, verdict: 'edit', editedText: editRaw })
            .expect(201);
        const review = await db.getRepository(Review).findOneByOrFail({ id: rv.body.id });
        expect(review.editedTextRaw).toBe(editRaw);
        expect(review.editedText).toBe(`EDIT ${run}`);

        const speakersCsv = async () =>
            (
                await http()
                    .get('/api/admin/export?format=curated-speakers&region=bordkhun')
                    .set(admin)
                    .expect(200)
            ).text;
        const me = await http().get('/api/contributors/me').set(as(author)).expect(200);
        expect(me.body.contributor.consentVersion).toBe('v1');
        const legacyMe = await http().get('/api/contributors/me').set(as(legacy)).expect(200);
        expect(legacyMe.body.contributor.consentVersion).toBeNull();
        const authorSpeaker = `web-${(me.body.contributor.id as string).replace(/-/g, '').slice(0, 10)}`;
        const legacySpeaker = `web-${(legacyMe.body.contributor.id as string).replace(/-/g, '').slice(0, 10)}`;
        let speakers = await speakersCsv();
        expect(speakers).toMatch(new RegExp(`${authorSpeaker},.*,train_publish,`));
        expect(speakers).toMatch(new RegExp(`${legacySpeaker},.*,yes,yes,[0-9-]+,,`));

        const pairsText = async () =>
            (await http().get('/api/admin/export?format=pairs').set(admin).expect(200)).text;
        expect(await pairsText()).toContain(`"id":"t${tr.body.id}-e${rv.body.id}"`);
        const queue = `/api/admin/reviews?after=${tr.body.id - 1}`;
        const pending = await http().get(queue).set(admin).expect(200);
        expect(pending.body.items).toEqual([
            expect.objectContaining({ id: tr.body.id, text: raw }),
        ]);

        // Withdrawal: the token stops working and the text and its edit leave every export.
        await http().post('/api/contributors/me/withdraw').set(as(author)).expect(204);
        await http().get('/api/contributors/me').set(as(author)).expect(401);
        const withdrawn = await http().get(queue).set(admin).expect(200);
        expect(withdrawn.body.items).toEqual([]);
        await http()
            .patch(`/api/admin/reviews/${tr.body.id}`)
            .set(admin)
            .send({ verdict: 'approved' })
            .expect(404);
        const pairs = await pairsText();
        expect(pairs).not.toContain(`"id":"t${tr.body.id}"`);
        expect(pairs).not.toContain(`"id":"t${tr.body.id}-e`);
        speakers = await speakersCsv();
        expect(speakers).not.toContain(authorSpeaker);
    });

    it('serves public stats', async () => {
        const res = await http().get('/api/stats').expect(200);
        expect(res.body.prompts.statement).toBeGreaterThan(0);
        expect(res.body.leaderboard[0]).not.toHaveProperty('tokenHash');
    });
});
