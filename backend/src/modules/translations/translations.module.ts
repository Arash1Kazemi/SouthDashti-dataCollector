import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContributorsModule } from '../contributors/contributors.module';
import { Skip } from './entities/skip.entity';
import { Translation } from './entities/translation.entity';
import { TranslationsController } from './translations.controller';
import { TranslationsService } from './translations.service';

@Module({
    imports: [TypeOrmModule.forFeature([Translation, Skip]), ContributorsModule],
    controllers: [TranslationsController],
    providers: [TranslationsService],
})
export class TranslationsModule {}
