"""Alembic environment. Driven from app.py (python app.py migrate / makemigration); no alembic.ini needed."""
from alembic import context

from app import Base, engine

target_metadata = Base.metadata


def run(connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        render_as_batch=True,  # lets ALTERs work on SQLite too
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


connection = context.config.attributes.get("connection")
if connection is not None:
    run(connection)
else:
    with engine.begin() as conn:
        run(conn)
