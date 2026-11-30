import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
import { JoinDto } from './dto/join.dto';
import { Contributor } from './entities/contributor.entity';

export interface ContributorProgress {
    translations: number;
    reviews: number;
    skips: number;
}

function hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class ContributorsService {
    constructor(
        @InjectRepository(Contributor)
        private readonly contributorRepo: Repository<Contributor>,
        private readonly dataSource: DataSource,
    ) {}

    /** Creates an anonymous contributor and returns the only copy of their token. */
    async join(dto: JoinDto): Promise<{ token: string; contributor: Contributor }> {
        const token = randomBytes(32).toString('base64url');
        const contributor = await this.contributorRepo.save(
            this.contributorRepo.create({
                tokenHash: hashToken(token),
                nickname: dto.nickname,
                region: dto.region,
                isNative: dto.isNative,
                ageRange: dto.ageRange,
                consentAt: new Date(),
                consentVersion: dto.consentVersion ?? null,
            }),
        );
        return { token, contributor };
    }

    findByToken(token: string): Promise<Contributor | null> {
        if (token.length > 128) {
            return Promise.resolve(null);
        }
        // A withdrawn contributor's token stops working.
        return this.contributorRepo.findOne({
            where: { tokenHash: hashToken(token), withdrawnAt: IsNull() },
        });
    }

    /** Withdraws consent. Their texts and edits are left out of every export from now on. */
    async withdraw(contributor: Contributor): Promise<void> {
        await this.contributorRepo.update({ id: contributor.id }, { withdrawnAt: new Date() });
    }

    async progress(contributorId: string): Promise<ContributorProgress> {
        const [row] = await this.dataSource.query<
            { translations: string; reviews: string; skips: string }[]
        >(
            `SELECT
                (SELECT count(*) FROM translations WHERE "contributorId" = $1) AS translations,
                (SELECT count(*) FROM reviews WHERE "reviewerId" = $1) AS reviews,
                (SELECT count(*) FROM skips WHERE "contributorId" = $1) AS skips`,
            [contributorId],
        );
        return {
            translations: Number(row.translations),
            reviews: Number(row.reviews),
            skips: Number(row.skips),
        };
    }
}
