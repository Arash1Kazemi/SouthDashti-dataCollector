import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Replaces the region code `dashti` (Dashti in general) with `dayyer` (Dayyer).
 *
 * Contributors who already picked `dashti` are moved to `other`: none of them chose Dayyer,
 * and `other` is the catch-all that is never merged with a named region.
 *
 * down() puts `dashti` back in the check; it fails while any contributor has region `dayyer`.
 * The moved contributors stay in `other`.
 */
export class ReplaceDashtiRegionWithDayyer1796721950594 implements MigrationInterface {
    name = 'ReplaceDashtiRegionWithDayyer1796721950594';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "contributors" DROP CONSTRAINT "CHK_contributors_region"`,
        );
        await queryRunner.query(
            `UPDATE "contributors" SET "region" = 'other' WHERE "region" = 'dashti'`,
        );
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD CONSTRAINT "CHK_contributors_region" CHECK ("region" IN ('shahniya', 'bordkhun', 'khormuj', 'kaki', 'dayyer', 'other'))`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "contributors" DROP CONSTRAINT "CHK_contributors_region"`,
        );
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD CONSTRAINT "CHK_contributors_region" CHECK ("region" IN ('shahniya', 'bordkhun', 'khormuj', 'kaki', 'dashti', 'other'))`,
        );
    }
}
