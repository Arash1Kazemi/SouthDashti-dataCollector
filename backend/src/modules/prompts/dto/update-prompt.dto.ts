import { IsBoolean } from 'class-validator';

export class UpdatePromptDto {
    @IsBoolean()
    isActive: boolean;
}
