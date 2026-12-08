import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Age is no longer collected: drops contributors.ageRange and its check (the stored ages are
 * deleted). Adds the region code `dashti` (Dashti in general, no single village).
 *
 * down() brings the column back empty and nullable (the old ages can't be restored), and fails
 * while any contributor still has region `dashti`.
 */
export class DropAgeRangeAddDashtiRegion1796715330421 implements MigrationInterface {
    name = 'DropAgeRangeAddDashtiRegion1796715330421';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "contributors" DROP CONSTRAINT "CHK_contributors_ageRange"`,
        );
        await queryRunner.query(`ALTER TABLE "contributors" DROP COLUMN "ageRange"`);
        await queryRunner.query(
            `ALTER TABLE "contributors" DROP CONSTRAINT "CHK_contributors_region"`,
        );
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD CONSTRAINT "CHK_contributors_region" CHECK ("region" IN ('shahniya', 'bordkhun', 'khormuj', 'kaki', 'dashti', 'other'))`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "contributors" DROP CONSTRAINT "CHK_contributors_region"`,
        );
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD CONSTRAINT "CHK_contributors_region" CHECK ("region" IN ('shahniya', 'bordkhun', 'khormuj', 'kaki', 'other'))`,
        );
        await queryRunner.query(`ALTER TABLE "contributors" ADD "ageRange" character varying(16)`);
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD CONSTRAINT "CHK_contributors_ageRange" CHECK ("ageRange" IN ('under18', '18-30', '31-50', '51+'))`,
        );
    }
}
