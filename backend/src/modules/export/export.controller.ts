import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiProduces, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { Response } from 'express';
import { REGIONS, type Region } from '../../core/common/constants';
import { EXPORT_FORMATS, ExportService, type ExportFormat } from './export.service';

class ExportQueryDto {
    /**
     * pairs / chat: JSONL for training.
     * curated-*: CSVs with the same columns as South-Dashti-dialect/data/curated/*.csv.
     */
    @IsIn(EXPORT_FORMATS)
    format: ExportFormat;

    /** Only this region's contributors. Omitted: all regions (each row carries its region). */
    @IsOptional()
    @IsIn(REGIONS)
    region?: Region;
}

/** Admin only (x-admin-key). */
@ApiTags('admin')
@ApiSecurity('admin-key')
@Controller('admin/export')
export class ExportController {
    constructor(private readonly exportService: ExportService) {}

    @ApiProduces('application/x-ndjson', 'text/csv')
    @Get()
    async export(@Query() query: ExportQueryDto, @Res() res: Response) {
        const file = await this.exportService.export(query.format, query.region);
        res.setHeader('Content-Type', file.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(file.body);
    }
}
