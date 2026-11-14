import {
    CanActivate,
    createParamDecorator,
    ExecutionContext,
    Injectable,
    UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { CONTRIBUTOR_TOKEN_HEADER } from '../common/constants';
import { ContributorsService } from '../../modules/contributors/contributors.service';
import type { Contributor } from '../../modules/contributors/entities/contributor.entity';

type RequestWithContributor = Request & { contributor?: Contributor };

/**
 * Resolves the anonymous contributor from the `x-contributor-token` header.
 * Use together with @Public(): these routes don't need the admin key, they need
 * a contributor.
 */
@Injectable()
export class ContributorGuard implements CanActivate {
    constructor(private readonly contributorsService: ContributorsService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest<RequestWithContributor>();
        const token = req.header(CONTRIBUTOR_TOKEN_HEADER);
        if (!token) {
            throw new UnauthorizedException('Missing contributor token');
        }
        const contributor = await this.contributorsService.findByToken(token);
        if (!contributor) {
            throw new UnauthorizedException('Unknown contributor token');
        }
        req.contributor = contributor;
        return true;
    }
}

/** The contributor resolved by ContributorGuard. */
export const CurrentContributor = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext): Contributor =>
        ctx.switchToHttp().getRequest<RequestWithContributor>().contributor,
);
