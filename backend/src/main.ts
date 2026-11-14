import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as dotenv from 'dotenv';
import { AppModule } from './app.module';

dotenv.config();

function resolveCorsOrigin(): string | string[] | boolean {
    const configured = process.env.CORS_ORIGINS?.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);

    if (configured && configured.length > 0) {
        return configured;
    }

    // The frontend reaches the API through its own /api rewrite (same origin), so
    // production needs no CORS at all unless CORS_ORIGINS says otherwise.
    return process.env.NODE_ENV !== 'production';
}

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);

    // Number of reverse proxies in front of the API, so per-IP rate limiting sees the
    // real client. Production: nginx → Next.js rewrite → API = 2.
    app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));

    app.setGlobalPrefix('api');

    const corsOrigin = resolveCorsOrigin();
    app.enableCors({
        origin: corsOrigin,
        methods: 'GET,HEAD,POST,PATCH,DELETE',
    });

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );

    app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

    const config = new DocumentBuilder()
        .setTitle('Dashti Collector API')
        .setDescription(
            'Collects Persian → Dashti translations from native speakers. ' +
                'Contributor routes need the x-contributor-token header from POST /api/contributors; ' +
                'admin routes need x-admin-key.',
        )
        .setVersion('1.0')
        .addApiKey({ type: 'apiKey', in: 'header', name: 'x-admin-key' }, 'admin-key')
        .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));

    const port = process.env.PORT || 4000;
    await app.listen(port, '0.0.0.0');
    console.log(`Dashti Collector API running on http://0.0.0.0:${port}/api`);
}
void bootstrap();
