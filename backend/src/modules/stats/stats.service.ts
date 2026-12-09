import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface PublicStats {
    prompts: { statement: number; qa: number; covered: number };
    translations: number;
    reviews: number;
    contributors: number;
    byRegion: { region: string; contributors: number; translations: number }[];
    leaderboard: { nickname: string; region: string; translations: number; reviews: number }[];
}

@Injectable()
export class StatsService {
    constructor(private readonly dataSource: DataSource) {}

    async publicStats(): Promise<PublicStats> {
        const [[totals], byRegion, leaderboard] = await Promise.all([
            this.dataSource.query<Record<string, string>[]>(`
                SELECT
                    (SELECT count(*) FROM prompts WHERE "isActive" AND kind = 'statement') AS statement,
                    (SELECT count(*) FROM prompts WHERE "isActive" AND kind = 'qa') AS qa,
                    (SELECT count(*) FROM prompts WHERE "isActive" AND "translationCount" > 0) AS covered,
                    (SELECT count(*) FROM translations) AS translations,
                    (SELECT count(*) FROM reviews) + (
                        SELECT count(*) FROM translations t
                        JOIN contributors c ON c.id = t."contributorId"
                        WHERE t."adminVerdict" IS NOT NULL AND c."withdrawnAt" IS NULL
                    ) AS reviews,
                    (SELECT count(*) FROM contributors) AS contributors
            `),
            this.dataSource.query<
                { region: string; contributors: string; translations: string }[]
            >(`
                SELECT c.region,
                       count(DISTINCT c.id) AS contributors,
                       count(t.id) AS translations
                FROM contributors c
                LEFT JOIN translations t ON t."contributorId" = c.id
                GROUP BY c.region
                ORDER BY translations DESC
            `),
            this.dataSource.query<
                { nickname: string; region: string; translations: string; reviews: string }[]
            >(`
                SELECT c.nickname, c.region,
                       (SELECT count(*) FROM translations t WHERE t."contributorId" = c.id) AS translations,
                       (SELECT count(*) FROM reviews r WHERE r."reviewerId" = c.id) AS reviews
                FROM contributors c
                ORDER BY translations DESC, reviews DESC, c."createdAt" ASC
                LIMIT 10
            `),
        ]);

        return {
            prompts: {
                statement: Number(totals.statement),
                qa: Number(totals.qa),
                covered: Number(totals.covered),
            },
            translations: Number(totals.translations),
            reviews: Number(totals.reviews),
            contributors: Number(totals.contributors),
            byRegion: byRegion.map((r) => ({
                region: r.region,
                contributors: Number(r.contributors),
                translations: Number(r.translations),
            })),
            leaderboard: leaderboard
                .filter((r) => Number(r.translations) + Number(r.reviews) > 0)
                .map((r) => ({
                    nickname: r.nickname,
                    region: r.region,
                    translations: Number(r.translations),
                    reviews: Number(r.reviews),
                })),
        };
    }
}
