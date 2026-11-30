import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NORMALIZATION_VERSION } from '../../core/common/constants';
import { isUniqueViolation } from '../../core/common/pg-errors';
import { normalizeText } from '../../core/common/text';
import { Contributor } from '../contributors/entities/contributor.entity';
import { Prompt } from '../prompts/entities/prompt.entity';
import { CreateSkipDto } from './dto/create-skip.dto';
import { CreateTranslationDto } from './dto/create-translation.dto';
import { Skip } from './entities/skip.entity';
import { Translation } from './entities/translation.entity';

@Injectable()
export class TranslationsService {
    constructor(private readonly dataSource: DataSource) {}

    async create(me: Contributor, dto: CreateTranslationDto): Promise<Translation> {
        try {
            return await this.dataSource.transaction(async (manager) => {
                const prompt = await manager.findOne(Prompt, { where: { id: dto.promptId } });
                if (!prompt || !prompt.isActive) {
                    throw new NotFoundException(`Prompt ${dto.promptId} not found`);
                }
                if (prompt.kind === 'qa' && !dto.answerText) {
                    throw new BadRequestException('answerText is required for a qa prompt');
                }
                if (prompt.kind === 'statement' && dto.answerText) {
                    throw new BadRequestException('answerText is only allowed for a qa prompt');
                }

                const translation = await manager.save(
                    manager.create(Translation, {
                        promptId: prompt.id,
                        contributorId: me.id,
                        text: normalizeText(dto.text),
                        answerText: dto.answerText ? normalizeText(dto.answerText) : null,
                        textRaw: dto.text,
                        answerTextRaw: dto.answerText ?? null,
                        normalizationVersion: NORMALIZATION_VERSION,
                    }),
                );
                await manager.increment(Prompt, { id: prompt.id }, 'translationCount', 1);
                return translation;
            });
        } catch (err) {
            if (isUniqueViolation(err)) {
                throw new ConflictException('You have already translated this prompt');
            }
            throw err;
        }
    }

    async skip(me: Contributor, dto: CreateSkipDto): Promise<Skip> {
        const exists = await this.dataSource.getRepository(Prompt).exists({
            where: { id: dto.promptId },
        });
        if (!exists) {
            throw new NotFoundException(`Prompt ${dto.promptId} not found`);
        }
        try {
            const repo = this.dataSource.getRepository(Skip);
            return await repo.save(
                repo.create({ promptId: dto.promptId, contributorId: me.id, reason: dto.reason }),
            );
        } catch (err) {
            if (isUniqueViolation(err)) {
                throw new ConflictException('You have already skipped this prompt');
            }
            throw err;
        }
    }
}
