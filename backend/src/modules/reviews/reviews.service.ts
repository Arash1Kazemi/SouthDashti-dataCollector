import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull, MoreThan, Not } from 'typeorm';
import { NORMALIZATION_VERSION, type AdminReviewVerdict } from '../../core/common/constants';
import { isUniqueViolation } from '../../core/common/pg-errors';
import { normalizeText } from '../../core/common/text';
import { Contributor } from '../contributors/entities/contributor.entity';
import { Translation } from '../translations/entities/translation.entity';
import { CreateReviewDto } from './dto/create-review.dto';
import { Review } from './entities/review.entity';

const ADMIN_PAGE_SIZE = 10;

@Injectable()
export class ReviewsService {
    constructor(private readonly dataSource: DataSource) {}

    async listForAdmin(reviewed: boolean, after = 0) {
        const rows = await this.dataSource.getRepository(Translation).find({
            where: {
                id: MoreThan(after),
                adminVerdict: reviewed ? Not(IsNull()) : IsNull(),
                contributor: { withdrawnAt: IsNull() },
            },
            select: {
                id: true,
                text: true,
                textRaw: true,
                answerText: true,
                answerTextRaw: true,
                adminVerdict: true,
                prompt: { faText: true, faAnswer: true },
                contributor: { region: true },
            },
            relations: { prompt: true, contributor: true },
            order: { id: 'ASC' },
            take: ADMIN_PAGE_SIZE + 1,
        });
        const items = rows.slice(0, ADMIN_PAGE_SIZE).map((row) => ({
            id: row.id,
            faText: row.prompt.faText,
            faAnswer: row.prompt.faAnswer,
            text: row.textRaw ?? row.text,
            answerText: row.answerTextRaw ?? row.answerText,
            region: row.contributor.region,
            verdict: row.adminVerdict,
        }));
        return {
            items,
            next: rows.length > ADMIN_PAGE_SIZE ? items[ADMIN_PAGE_SIZE - 1].id : null,
        };
    }

    async setAdminVerdict(id: number, verdict: AdminReviewVerdict) {
        const result = await this.dataSource
            .createQueryBuilder()
            .update(Translation)
            .set({ adminVerdict: verdict })
            .where('id = :id', { id })
            .andWhere(
                '"contributorId" IN (SELECT id FROM contributors WHERE "withdrawnAt" IS NULL)',
            )
            .execute();
        if (!result.affected) {
            throw new NotFoundException(`Translation ${id} not found`);
        }
        return { verdict };
    }

    async create(me: Contributor, dto: CreateReviewDto): Promise<Review> {
        if (dto.verdict !== 'edit' && (dto.editedText || dto.editedAnswerText)) {
            throw new BadRequestException('Edited text is only allowed with verdict = edit');
        }

        try {
            return await this.dataSource.transaction(async (manager) => {
                const translation = await manager.findOne(Translation, {
                    where: { id: dto.translationId },
                    relations: { contributor: true, prompt: true },
                });
                if (!translation) {
                    throw new NotFoundException(`Translation ${dto.translationId} not found`);
                }
                // Same rules as the review picker, enforced again so a crafted request
                // can't vote on its own work or on another variety.
                if (translation.contributorId === me.id) {
                    throw new ForbiddenException('You cannot review your own translation');
                }
                if (!me.isNative || translation.contributor.region !== me.region) {
                    throw new ForbiddenException(
                        'Only native speakers of the same region can review this translation',
                    );
                }
                if (
                    dto.verdict === 'edit' &&
                    translation.prompt.kind === 'statement' &&
                    dto.editedAnswerText
                ) {
                    throw new BadRequestException(
                        'editedAnswerText is only allowed for qa translations',
                    );
                }

                const isEdit = dto.verdict === 'edit';
                const isQaEdit = isEdit && translation.prompt.kind === 'qa';
                const review = await manager.save(
                    manager.create(Review, {
                        translationId: translation.id,
                        reviewerId: me.id,
                        verdict: dto.verdict,
                        editedText: isEdit && dto.editedText ? normalizeText(dto.editedText) : null,
                        // An answer the editor didn't send is copied from the original; its raw
                        // field stays null, which records that the editor didn't write it.
                        editedAnswerText: isQaEdit
                            ? dto.editedAnswerText
                                ? normalizeText(dto.editedAnswerText)
                                : translation.answerText
                            : null,
                        editedTextRaw: isEdit ? (dto.editedText ?? null) : null,
                        editedAnswerTextRaw: isQaEdit ? (dto.editedAnswerText ?? null) : null,
                        normalizationVersion: isEdit ? NORMALIZATION_VERSION : null,
                    }),
                );

                await manager.increment(Translation, { id: translation.id }, 'reviewCount', 1);
                await manager.increment(
                    Translation,
                    { id: translation.id },
                    dto.verdict === 'up' ? 'upVotes' : 'downVotes',
                    1,
                );
                return review;
            });
        } catch (err) {
            if (isUniqueViolation(err)) {
                throw new ConflictException('You have already reviewed this translation');
            }
            throw err;
        }
    }
}
