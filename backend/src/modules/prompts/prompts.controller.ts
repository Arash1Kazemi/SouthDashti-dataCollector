import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ImportPromptsDto } from './dto/import-prompts.dto';
import { UpdatePromptDto } from './dto/update-prompt.dto';
import { PromptsService } from './prompts.service';

/** Admin only (x-admin-key): manage the Persian prompt bank. */
@ApiTags('admin')
@ApiSecurity('admin-key')
@Controller('admin/prompts')
export class PromptsController {
    constructor(private readonly promptsService: PromptsService) {}

    /** Add prompts (same shape as data/sentences.json). Existing ones are skipped. */
    @Post('import')
    import(@Body() dto: ImportPromptsDto) {
        return this.promptsService.import(dto);
    }

    @Get('flagged')
    flagged() {
        return this.promptsService.flagged();
    }

    @Patch(':id')
    update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePromptDto) {
        return this.promptsService.setActive(id, dto.isActive);
    }
}
