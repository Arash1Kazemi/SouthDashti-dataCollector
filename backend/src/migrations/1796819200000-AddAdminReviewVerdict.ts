import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAdminReviewVerdict1796819200000 implements MigrationInterface {
    name = 'AddAdminReviewVerdict1796819200000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "translations" ADD "adminVerdict" varchar(8),
                ADD CONSTRAINT "CHK_translations_admin_verdict" CHECK ("adminVerdict" IN ('approved', 'rejected'))`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "translations" DROP COLUMN "adminVerdict"`);
    }
}
