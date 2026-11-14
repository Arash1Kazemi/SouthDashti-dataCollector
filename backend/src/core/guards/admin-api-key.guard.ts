import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Global guard: every route requires the shared admin key in the `x-admin-key`
 * header unless it is marked with @Public(). Fails closed: if ADMIN_API_KEY
 * isn't configured, admin routes are blocked entirely rather than left open.
 */
@Injectable()
export class AdminApiKeyGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly configService: ConfigService,
    ) {}

    canActivate(context: ExecutionContext): boolean {
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic) {
            return true;
        }

        const adminKey = this.configService.get<string>('ADMIN_API_KEY');
        if (!adminKey) {
            throw new UnauthorizedException('Admin API key is not configured on the server');
        }

        const provided = context.switchToHttp().getRequest<Request>().header('x-admin-key');
        if (!provided || !keysMatch(provided, adminKey)) {
            throw new UnauthorizedException('Invalid or missing admin API key');
        }

        return true;
    }
}

// Constant-time comparison so the key can't be guessed byte-by-byte from response timing.
function keysMatch(provided: string, expected: string): boolean {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
}
