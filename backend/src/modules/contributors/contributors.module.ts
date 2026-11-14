import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContributorGuard } from '../../core/guards/contributor.guard';
import { ContributorsController } from './contributors.controller';
import { ContributorsService } from './contributors.service';
import { Contributor } from './entities/contributor.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Contributor])],
    controllers: [ContributorsController],
    providers: [ContributorsService, ContributorGuard],
    exports: [ContributorsService, ContributorGuard],
})
export class ContributorsModule {}
