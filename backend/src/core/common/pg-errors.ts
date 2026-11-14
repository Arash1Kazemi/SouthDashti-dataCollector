import { QueryFailedError } from 'typeorm';

/** Postgres unique_violation. */
export function isUniqueViolation(err: unknown): boolean {
    return (
        err instanceof QueryFailedError &&
        (err as QueryFailedError & { driverError?: { code?: string } }).driverError?.code ===
            '23505'
    );
}
