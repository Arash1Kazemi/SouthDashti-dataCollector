import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { Public } from './core/guards/public.decorator';

@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller()
export class AppController {
    constructor(private readonly dataSource: DataSource) {}

    /** Used by the Docker healthcheck and the deploy job: OK only when the DB answers. */
    @Get('health')
    async health() {
        try {
            await this.dataSource.query('SELECT 1');
        } catch {
            throw new ServiceUnavailableException('Database unreachable');
        }
        return { status: 'ok' };
    }
}
