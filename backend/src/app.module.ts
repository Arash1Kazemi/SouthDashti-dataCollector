import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { DatabaseModule } from './core/database/database.module';
import { AdminApiKeyGuard } from './core/guards/admin-api-key.guard';
import { ContributorsModule } from './modules/contributors/contributors.module';
import { ExportModule } from './modules/export/export.module';
import { PromptsModule } from './modules/prompts/prompts.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { StatsModule } from './modules/stats/stats.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { TranslationsModule } from './modules/translations/translations.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: '.env',
        }),
        // Global per-IP limit; sign-up has its own stricter @Throttle.
        // THROTTLE_DISABLED=true only for the e2e tests, which sign up several contributors at once.
        ThrottlerModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
                throttlers: [{ ttl: 60_000, limit: 120 }],
                skipIf: () => config.get<string>('THROTTLE_DISABLED') === 'true',
            }),
        }),
        DatabaseModule,
        ContributorsModule,
        PromptsModule,
        TasksModule,
        TranslationsModule,
        ReviewsModule,
        StatsModule,
        ExportModule,
    ],
    controllers: [AppController],
    providers: [
        // Deny-by-default: every route needs the admin key unless marked @Public().
        { provide: APP_GUARD, useClass: AdminApiKeyGuard },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
    ],
})
export class AppModule {}
