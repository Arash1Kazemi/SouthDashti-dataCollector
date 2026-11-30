import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Keeps contributor text exactly as typed next to the normalized columns, records which consent
 * notice each new contributor accepted, and lets a contributor withdraw. Additive only: existing
 * rows keep null verbatim fields and a null consent version.
 */
export class VerbatimTextAndConsentVersion1796060056150 implements MigrationInterface {
    name = 'VerbatimTextAndConsentVersion1796060056150';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TABLE "consent_notices" ("version" character varying(32) NOT NULL, "scope" character varying(32) NOT NULL, "text" text NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5bf186230811915d9b60b2de7eb" PRIMARY KEY ("version"))`,
        );
        // Must match the consent label in frontend/src/components/JoinForm.tsx (CONSENT_VERSION = 'v1').
        await queryRunner.query(
            `INSERT INTO "consent_notices" ("version", "scope", "text") VALUES ($1, $2, $3)`,
            [
                'v1',
                'train_publish',
                'موافقم جمله‌هایی که می‌نویسم بدون نام منتشر شوند و برای ساخت و آموزش یک هوش مصنوعی باز برای زبان دشتی به کار بروند.',
            ],
        );
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD "consentVersion" character varying(32)`,
        );
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD "withdrawnAt" TIMESTAMP WITH TIME ZONE`,
        );
        await queryRunner.query(`ALTER TABLE "translations" ADD "textRaw" text`);
        await queryRunner.query(`ALTER TABLE "translations" ADD "answerTextRaw" text`);
        await queryRunner.query(`ALTER TABLE "translations" ADD "normalizationVersion" smallint`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD "editedTextRaw" text`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD "editedAnswerTextRaw" text`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD "normalizationVersion" smallint`);
        await queryRunner.query(
            `ALTER TABLE "contributors" ADD CONSTRAINT "FK_1fda18c4df74a2ccf307a128239" FOREIGN KEY ("consentVersion") REFERENCES "consent_notices"("version") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "contributors" DROP CONSTRAINT "FK_1fda18c4df74a2ccf307a128239"`,
        );
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "normalizationVersion"`);
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "editedAnswerTextRaw"`);
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "editedTextRaw"`);
        await queryRunner.query(`ALTER TABLE "translations" DROP COLUMN "normalizationVersion"`);
        await queryRunner.query(`ALTER TABLE "translations" DROP COLUMN "answerTextRaw"`);
        await queryRunner.query(`ALTER TABLE "translations" DROP COLUMN "textRaw"`);
        await queryRunner.query(`ALTER TABLE "contributors" DROP COLUMN "withdrawnAt"`);
        await queryRunner.query(`ALTER TABLE "contributors" DROP COLUMN "consentVersion"`);
        await queryRunner.query(`DROP TABLE "consent_notices"`);
    }
}
