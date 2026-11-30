import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** The exact sign-up consent text, stored once per version. Rows are added by migrations only. */
@Entity('consent_notices')
export class ConsentNotice {
    @PrimaryColumn({ type: 'varchar', length: 32 })
    version: string;

    /** What the notice allows, in the training repo's vocabulary (archive_only | train | train_publish). */
    @Column({ type: 'varchar', length: 32 })
    scope: string;

    /** The Persian text shown next to the consent checkbox. */
    @Column({ type: 'text' })
    text: string;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
