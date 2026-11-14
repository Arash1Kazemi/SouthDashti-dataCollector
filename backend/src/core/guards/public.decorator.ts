import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route (or a whole controller) as reachable without the admin key.
 * Everything not marked is admin-only, so a newly added endpoint is private
 * until someone deliberately opens it.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
