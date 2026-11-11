"""check constraints: only valid kinds, skip reasons and review verdicts can be stored

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-10
"""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

CHECKS = [
    ("sentences", "ck_sentences_kind", "kind IN ('statement', 'question', 'answer')"),
    ("skips", "ck_skips_reason", "reason IN ('skip', 'unnatural')"),
    ("reviews", "ck_reviews_verdict", "verdict IN ('up', 'down', 'edit', 'skip')"),
    ("reviews", "ck_reviews_edit_has_text", "verdict <> 'edit' OR edited_text IS NOT NULL"),
]


def upgrade() -> None:
    for table, name, condition in CHECKS:
        with op.batch_alter_table(table) as batch:
            batch.create_check_constraint(name, condition)


def downgrade() -> None:
    for table, name, _ in reversed(CHECKS):
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(name, type_="check")
