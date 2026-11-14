import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1794652551652 implements MigrationInterface {
    name = 'InitialSchema1794652551652';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
        await queryRunner.query(
            `CREATE TABLE "contributors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tokenHash" character varying(64) NOT NULL, "nickname" character varying(40) NOT NULL, "region" character varying(32) NOT NULL, "isNative" boolean NOT NULL, "ageRange" character varying(16) NOT NULL, "consentAt" TIMESTAMP WITH TIME ZONE NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_f4b83d4b6046366aa2c468ff00a" UNIQUE ("tokenHash"), CONSTRAINT "CHK_contributors_ageRange" CHECK ("ageRange" IN ('under18', '18-30', '31-50', '51+')), CONSTRAINT "CHK_contributors_region" CHECK ("region" IN ('shahniya', 'bordkhun', 'khormuj', 'kaki', 'other')), CONSTRAINT "PK_c94ff4e6bca235dc30625c92c90" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE TABLE "prompts" ("id" SERIAL NOT NULL, "kind" character varying(16) NOT NULL, "faText" text NOT NULL, "faAnswer" text, "category" character varying(32) NOT NULL DEFAULT 'general', "translationCount" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_prompts_kind_faText" UNIQUE ("kind", "faText"), CONSTRAINT "CHK_prompts_qa_has_answer" CHECK (("kind" = 'qa') = ("faAnswer" IS NOT NULL)), CONSTRAINT "CHK_prompts_kind" CHECK ("kind" IN ('statement', 'qa')), CONSTRAINT "PK_21f33798862975179e40b216a1d" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_prompts_pick" ON "prompts" ("isActive", "kind", "translationCount") `,
        );
        await queryRunner.query(
            `CREATE TABLE "skips" ("id" SERIAL NOT NULL, "promptId" integer NOT NULL, "contributorId" uuid NOT NULL, "reason" character varying(16) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_skips_once" UNIQUE ("promptId", "contributorId"), CONSTRAINT "CHK_skips_reason" CHECK ("reason" IN ('skip', 'unnatural')), CONSTRAINT "PK_df44fff58c683bc4f9bd75174e2" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_1276695db39cfde48b3b86d53a" ON "skips" ("promptId") `,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_f2fd8f3a5a4354477969486659" ON "skips" ("contributorId") `,
        );
        await queryRunner.query(
            `CREATE TABLE "translations" ("id" SERIAL NOT NULL, "promptId" integer NOT NULL, "contributorId" uuid NOT NULL, "text" text NOT NULL, "answerText" text, "reviewCount" integer NOT NULL DEFAULT '0', "upVotes" integer NOT NULL DEFAULT '0', "downVotes" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_translations_once" UNIQUE ("promptId", "contributorId"), CONSTRAINT "PK_aca248c72ae1fb2390f1bf4cd87" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_9f7e4149cf61fef7020950bbac" ON "translations" ("promptId") `,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_69dbf800e1b494eb34be050db8" ON "translations" ("contributorId") `,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_translations_review_pick" ON "translations" ("reviewCount") `,
        );
        await queryRunner.query(
            `CREATE TABLE "reviews" ("id" SERIAL NOT NULL, "translationId" integer NOT NULL, "reviewerId" uuid NOT NULL, "verdict" character varying(8) NOT NULL, "editedText" text, "editedAnswerText" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_reviews_once" UNIQUE ("translationId", "reviewerId"), CONSTRAINT "CHK_reviews_edit_has_text" CHECK ("verdict" <> 'edit' OR "editedText" IS NOT NULL), CONSTRAINT "CHK_reviews_verdict" CHECK ("verdict" IN ('up', 'down', 'edit')), CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id"))`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_c55333aaa0bcc050b0d48c3d0e" ON "reviews" ("translationId") `,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_f9238c3e3739dc40322f577fc4" ON "reviews" ("reviewerId") `,
        );
        await queryRunner.query(
            `ALTER TABLE "skips" ADD CONSTRAINT "FK_1276695db39cfde48b3b86d53ac" FOREIGN KEY ("promptId") REFERENCES "prompts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "skips" ADD CONSTRAINT "FK_f2fd8f3a5a4354477969486659f" FOREIGN KEY ("contributorId") REFERENCES "contributors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "translations" ADD CONSTRAINT "FK_9f7e4149cf61fef7020950bbac6" FOREIGN KEY ("promptId") REFERENCES "prompts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "translations" ADD CONSTRAINT "FK_69dbf800e1b494eb34be050db85" FOREIGN KEY ("contributorId") REFERENCES "contributors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "reviews" ADD CONSTRAINT "FK_c55333aaa0bcc050b0d48c3d0ea" FOREIGN KEY ("translationId") REFERENCES "translations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "reviews" ADD CONSTRAINT "FK_f9238c3e3739dc40322f577fc46" FOREIGN KEY ("reviewerId") REFERENCES "contributors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "reviews" DROP CONSTRAINT "FK_f9238c3e3739dc40322f577fc46"`,
        );
        await queryRunner.query(
            `ALTER TABLE "reviews" DROP CONSTRAINT "FK_c55333aaa0bcc050b0d48c3d0ea"`,
        );
        await queryRunner.query(
            `ALTER TABLE "translations" DROP CONSTRAINT "FK_69dbf800e1b494eb34be050db85"`,
        );
        await queryRunner.query(
            `ALTER TABLE "translations" DROP CONSTRAINT "FK_9f7e4149cf61fef7020950bbac6"`,
        );
        await queryRunner.query(
            `ALTER TABLE "skips" DROP CONSTRAINT "FK_f2fd8f3a5a4354477969486659f"`,
        );
        await queryRunner.query(
            `ALTER TABLE "skips" DROP CONSTRAINT "FK_1276695db39cfde48b3b86d53ac"`,
        );
        await queryRunner.query(`DROP INDEX "public"."IDX_f9238c3e3739dc40322f577fc4"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c55333aaa0bcc050b0d48c3d0e"`);
        await queryRunner.query(`DROP TABLE "reviews"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_translations_review_pick"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_69dbf800e1b494eb34be050db8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9f7e4149cf61fef7020950bbac"`);
        await queryRunner.query(`DROP TABLE "translations"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f2fd8f3a5a4354477969486659"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1276695db39cfde48b3b86d53a"`);
        await queryRunner.query(`DROP TABLE "skips"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_prompts_pick"`);
        await queryRunner.query(`DROP TABLE "prompts"`);
        await queryRunner.query(`DROP TABLE "contributors"`);
    }
}
