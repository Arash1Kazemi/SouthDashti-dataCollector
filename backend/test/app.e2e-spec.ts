/**
 * End-to-end flow against a real, migrated and seeded Postgres (DB_* env vars).
 * CI gives it a fresh database; locally point DB_NAME at a throwaway database.
 * Texts are placeholders, never Dashti.
 */
import { ClassSerializerInterceptor, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const ADMIN_KEY = 'e2e-admin-key';
const run = Math.random().toString(36).slice(2, 8);

describe('Dashti collector (e2e)', () => {
    let app: INestApplication;
    const http = () => request(app.getHttpServer());

    async function join(region: string, isNative = true): Promise<string> {
        const res = await http()
            .post('/api/contributors')
            .send({
                nickname: `e2e-${region}-${run}`,
                region,
                isNative,
                ageRange: '18-30',
                consent: true,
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
        const base = { nickname: 'x', region: 'shahniya', isNative: true, ageRange: '18-30' };
        await http()
            .post('/api/contributors')
            .send({ ...base, consent: false })
            .expect(400);
        await http()
            .post('/api/contributors')
            .send({ ...base, region: 'tehran', consent: true })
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

    it('serves public stats', async () => {
        const res = await http().get('/api/stats').expect(200);
        expect(res.body.prompts.statement).toBeGreaterThan(0);
        expect(res.body.leaderboard[0]).not.toHaveProperty('tokenHash');
    });
});
