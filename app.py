"""Dashti data collector: database, models, API, static frontend and seeding — all in one file.

Migrate: python app.py migrate                         (backs up first if the DB has data)
Backup:  runs automatically on the server (BACKUP_TARGET); also python app.py backup / backups / restore
Seed:    python app.py seed [path/to/sentences.json]   (safe to re-run)
Run:     uvicorn app:app --reload --port 8000          (refuses to start if the schema isn't migrated)
New migration after a model change:  python app.py makemigration "what changed"

Uses SQLite in data/ locally, PostgreSQL in production (set DATABASE_URL).
Schema changes go ONLY through Alembic migrations in migrations/ — never drop or recreate tables.
"""
import gzip
import hashlib
import json
import os
import random
import secrets
import shutil
import sys
import tempfile
import threading
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import (Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, Text,
                        UniqueConstraint, create_engine, func, inspect, select, text)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

# ---------- config ----------
ROOT = Path(__file__).resolve().parent
(ROOT / "data").mkdir(exist_ok=True)

ADMIN_KEY = os.getenv("ADMIN_KEY", "dev-admin-key")
REGIONS = {"bordkhun", "kaki", "khormuj", "other"}
AGE_RANGES = {"under18", "18-30", "31-50", "51+"}
MAX_REVIEWS_PER_TRANSLATION = 2
# Share of each task type shown to contributors.
TASK_WEIGHTS = {"statement": 0.50, "qa": 0.35, "review": 0.15}

# ---------- database ----------
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{ROOT / 'data' / 'dashti.db'}")
# Normalise Postgres URLs so SQLAlchemy uses the psycopg (v3) driver.
for prefix in ("postgres://", "postgresql://"):
    if DATABASE_URL.startswith(prefix):
        DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len(prefix):]
        break

IS_SQLITE = DATABASE_URL.startswith("sqlite")
IS_PRODUCTION = os.getenv("APP_ENV", "development") == "production"
if IS_PRODUCTION and IS_SQLITE:
    # On a PaaS the container disk is wiped on redeploy: SQLite there means silent data loss.
    raise RuntimeError("APP_ENV=production requires DATABASE_URL to point at PostgreSQL.")
if IS_PRODUCTION and ADMIN_KEY == "dev-admin-key":
    raise RuntimeError("APP_ENV=production requires a strong ADMIN_KEY.")

# Backups run inside the app on the server and are stored OFF the app container
# (the container disk is wiped on redeploy). Targets:
#   BACKUP_TARGET=s3   S3-compatible object storage (Liara / ArvanCloud): BACKUP_S3_ENDPOINT,
#                      BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY, BACKUP_S3_SECRET_KEY [, BACKUP_S3_REGION]
#   BACKUP_TARGET=dir  a mounted persistent disk on the server: BACKUP_DIR
BACKUP_TARGET = os.getenv("BACKUP_TARGET", "").strip().lower()
BACKUP_INTERVAL_HOURS = float(os.getenv("BACKUP_INTERVAL_HOURS", "24"))
BACKUP_KEEP_RECENT = int(os.getenv("BACKUP_KEEP_RECENT", "30"))    # newest N backups
BACKUP_KEEP_MONTHLY = int(os.getenv("BACKUP_KEEP_MONTHLY", "24"))  # plus first backup of each of the last N months
if BACKUP_TARGET not in ("", "s3", "dir"):
    raise RuntimeError("BACKUP_TARGET must be 's3' or 'dir'.")
if IS_PRODUCTION and not BACKUP_TARGET:
    raise RuntimeError("APP_ENV=production requires BACKUP_TARGET (s3 or dir) so data is backed up on the server.")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if IS_SQLITE else {},
    pool_pre_ping=True,
    **({} if IS_SQLITE else {"pool_size": 5, "max_overflow": 5, "pool_recycle": 1800}),
)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------- models ----------
def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Sentence(Base):
    """A Persian prompt. kind = statement | question | answer (question/answer share a pair_id)."""
    __tablename__ = "sentences"
    __table_args__ = (
        UniqueConstraint("fa_text", "kind", name="uq_sentence_text_kind"),
        CheckConstraint("kind IN ('statement', 'question', 'answer')", name="ck_sentences_kind"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    fa_text: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(String(16), index=True)
    pair_id: Mapped[str | None] = mapped_column(String(32), index=True, nullable=True)
    category: Mapped[str] = mapped_column(String(32), default="general")
    translation_count: Mapped[int] = mapped_column(Integer, default=0, index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Contributor(Base):
    __tablename__ = "contributors"

    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    nickname: Mapped[str] = mapped_column(String(40))
    region: Mapped[str] = mapped_column(String(32))
    native: Mapped[bool] = mapped_column(Boolean)
    age_range: Mapped[str] = mapped_column(String(16))
    consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Translation(Base):
    __tablename__ = "translations"
    __table_args__ = (UniqueConstraint("sentence_id", "contributor_id", name="uq_translation_once"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    sentence_id: Mapped[int] = mapped_column(ForeignKey("sentences.id"), index=True)
    contributor_id: Mapped[int] = mapped_column(ForeignKey("contributors.id"), index=True)
    dashti_text: Mapped[str] = mapped_column(Text)
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Skip(Base):
    """reason = skip (too hard / don't know) | unnatural (sentence doesn't fit Dashti)."""
    __tablename__ = "skips"
    __table_args__ = (
        UniqueConstraint("sentence_id", "contributor_id", name="uq_skip_once"),
        CheckConstraint("reason IN ('skip', 'unnatural')", name="ck_skips_reason"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    sentence_id: Mapped[int] = mapped_column(ForeignKey("sentences.id"), index=True)
    contributor_id: Mapped[int] = mapped_column(ForeignKey("contributors.id"), index=True)
    reason: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Review(Base):
    """verdict = up | down | edit (edit carries a corrected Dashti text) | skip (reviewer unsure)."""
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("translation_id", "reviewer_id", name="uq_review_once"),
        CheckConstraint("verdict IN ('up', 'down', 'edit', 'skip')", name="ck_reviews_verdict"),
        CheckConstraint("verdict <> 'edit' OR edited_text IS NOT NULL", name="ck_reviews_edit_has_text"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    translation_id: Mapped[int] = mapped_column(ForeignKey("translations.id"), index=True)
    reviewer_id: Mapped[int] = mapped_column(ForeignKey("contributors.id"), index=True)
    verdict: Mapped[str] = mapped_column(String(8))
    edited_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BackupRun(Base):
    """One row per backup attempt, so the server keeps a history of what was backed up and when."""
    __tablename__ = "backup_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    label: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(8), index=True)  # running | ok | failed
    name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    row_counts: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON {table: rows}
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# ---------- migrations ----------
MIGRATIONS_DIR = ROOT / "migrations"


def _alembic_config(connection=None):
    from alembic.config import Config
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    cfg.attributes["connection"] = connection
    return cfg


def _schema_state() -> tuple[str | None, str]:
    """(revision the DB is at, newest revision in migrations/)."""
    from alembic.runtime.migration import MigrationContext
    from alembic.script import ScriptDirectory
    head = ScriptDirectory.from_config(_alembic_config()).get_current_head()
    with engine.connect() as conn:
        current = MigrationContext.configure(conn).get_current_revision()
    return current, head


def check_schema() -> None:
    current, head = _schema_state()
    if current != head:
        raise RuntimeError(
            f"Database schema is at {current or 'nothing'}, code expects {head}. Run: python app.py migrate")


def migrate(target: str = "head") -> None:
    """Bring the DB to `target` (default: the newest migration). If the DB has data, it is backed up first.
    In production a failed (or unconfigured) backup stops the migration."""
    from alembic import command
    current, head = _schema_state()
    head = head if target == "head" else target
    with engine.connect() as conn:
        existing = set(inspect(conn).get_table_names())
    if current is None and "sentences" in existing:
        # Database created before migrations existed: record it as the baseline instead of recreating it.
        with engine.begin() as conn:
            command.stamp(_alembic_config(conn), "0001")
        current = "0001"
        print("existing database recorded as baseline 0001")
    if current == head:
        print(f"schema up to date ({head})")
        return
    if "sentences" in existing:
        if BACKUP_TARGET:
            # Taken with the CURRENT schema, so backup_runs may not exist yet: don't record the run.
            backup(f"pre-migrate-{current}-to-{head}", record=False)
        elif IS_PRODUCTION:
            raise RuntimeError("Refusing to migrate production without a backup: set BACKUP_TARGET.")
        else:
            print("warning: BACKUP_TARGET not set, migrating this development DB without a backup")
    with engine.begin() as conn:
        command.upgrade(_alembic_config(conn), head)
    print(f"migrated {current or 'empty'} -> {head}")


# ---------- backups ----------
# Format: gzip'd JSON lines. Line 1 = header (schema revision, time), then one line per row
# ({"t": table, "r": row}) in foreign-key order, last line = footer with row counts.
# A file without a matching footer is incomplete and is never uploaded or restored.
BACKUP_TABLES = ["sentences", "contributors", "translations", "skips", "reviews"]  # FK order
BACKUP_PREFIX = "dashti_"
BACKUP_SUFFIX = ".jsonl.gz"


class DirStore:
    def __init__(self, path: str):
        if not path:
            raise RuntimeError("BACKUP_TARGET=dir needs BACKUP_DIR (a persistent disk mounted on the server).")
        self.root = Path(path)
        self.root.mkdir(parents=True, exist_ok=True)

    def put(self, name: str, src: Path) -> None:
        tmp = self.root / f".{name}.partial"
        shutil.copyfile(src, tmp)
        os.replace(tmp, self.root / name)  # atomic: a half-written file never has the real name

    def get(self, name: str, dest: Path) -> None:
        shutil.copyfile(self.root / name, dest)

    def list(self) -> list[str]:
        return sorted(p.name for p in self.root.iterdir() if not p.name.startswith("."))

    def delete(self, name: str) -> None:
        (self.root / name).unlink(missing_ok=True)


class S3Store:
    def __init__(self):
        import boto3
        from botocore.config import Config as BotoConfig
        need = ["BACKUP_S3_ENDPOINT", "BACKUP_S3_BUCKET", "BACKUP_S3_ACCESS_KEY", "BACKUP_S3_SECRET_KEY"]
        missing = [k for k in need if not os.getenv(k)]
        if missing:
            raise RuntimeError("BACKUP_TARGET=s3 needs " + ", ".join(missing))
        self.bucket = os.environ["BACKUP_S3_BUCKET"]
        self.prefix = os.getenv("BACKUP_S3_PREFIX", "dashti-backups/")
        self.s3 = boto3.client(
            "s3", endpoint_url=os.environ["BACKUP_S3_ENDPOINT"],
            aws_access_key_id=os.environ["BACKUP_S3_ACCESS_KEY"],
            aws_secret_access_key=os.environ["BACKUP_S3_SECRET_KEY"],
            region_name=os.getenv("BACKUP_S3_REGION", "us-east-1"),
            config=BotoConfig(s3={"addressing_style": os.getenv("BACKUP_S3_ADDRESSING", "path")},
                              retries={"max_attempts": 5, "mode": "standard"}),
        )

    def put(self, name: str, src: Path) -> None:
        self.s3.upload_file(str(src), self.bucket, self.prefix + name)

    def get(self, name: str, dest: Path) -> None:
        self.s3.download_file(self.bucket, self.prefix + name, str(dest))

    def list(self) -> list[str]:
        names = []
        for page in self.s3.get_paginator("list_objects_v2").paginate(Bucket=self.bucket, Prefix=self.prefix):
            names += [o["Key"][len(self.prefix):] for o in page.get("Contents", [])]
        return sorted(names)

    def delete(self, name: str) -> None:
        self.s3.delete_object(Bucket=self.bucket, Key=self.prefix + name)


def backup_store():
    if BACKUP_TARGET == "s3":
        return S3Store()
    if BACKUP_TARGET == "dir":
        return DirStore(os.getenv("BACKUP_DIR", ""))
    raise RuntimeError("No backup target configured: set BACKUP_TARGET=s3 or BACKUP_TARGET=dir.")


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _json_default(v):
    if isinstance(v, datetime):
        return v.isoformat()
    raise TypeError(type(v))


def _dump(path: Path) -> dict[str, int]:
    """Write a consistent snapshot of every data table to `path`. Returns row counts."""
    from alembic.runtime.migration import MigrationContext
    tables = Base.metadata.tables
    counts: dict[str, int] = {}
    opts = {} if IS_SQLITE else {"isolation_level": "REPEATABLE READ"}  # one snapshot for all tables
    with engine.connect().execution_options(**opts) as conn, conn.begin(), \
            gzip.open(path, "wt", encoding="utf-8") as f:
        rev = MigrationContext.configure(conn).get_current_revision()
        f.write(json.dumps({"format": "dashti-backup", "version": 1, "schema": rev,
                            "created_at": utcnow().isoformat()}) + "\n")
        for name in BACKUP_TABLES:
            t = tables[name]
            counts[name] = 0
            for row in conn.execute(select(t).order_by(t.c.id)).mappings():
                f.write(json.dumps({"t": name, "r": dict(row)}, ensure_ascii=False, default=_json_default) + "\n")
                counts[name] += 1
        f.write(json.dumps({"end": True, "counts": counts}) + "\n")
    return counts


def _read_backup(path: Path) -> tuple[dict, dict[str, list[dict]], dict[str, int]]:
    """Parse and fully verify a backup file. Raises if it is incomplete or inconsistent."""
    rows: dict[str, list[dict]] = {name: [] for name in BACKUP_TABLES}
    header = footer = None
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for i, line in enumerate(f):
            obj = json.loads(line)
            if i == 0:
                header = obj
            elif obj.get("end"):
                footer = obj
            else:
                rows[obj["t"]].append(obj["r"])
    if not header or header.get("format") != "dashti-backup":
        raise RuntimeError("not a dashti backup file")
    if not footer:
        raise RuntimeError("backup is incomplete (no footer)")
    actual = {name: len(r) for name, r in rows.items()}
    if actual != footer["counts"]:
        raise RuntimeError(f"row counts don't match footer: {actual} vs {footer['counts']}")
    return header, rows, actual


def _rotate(store) -> list[str]:
    """Keep the newest BACKUP_KEEP_RECENT backups plus the first backup of each of the last
    BACKUP_KEEP_MONTHLY months. Names start with a UTC timestamp, so name order = age order."""
    names = [n for n in store.list() if n.startswith(BACKUP_PREFIX) and n.endswith(BACKUP_SUFFIX)]
    keep = set(names[-BACKUP_KEEP_RECENT:]) if BACKUP_KEEP_RECENT > 0 else set()
    first_of_month: dict[str, str] = {}
    for n in names:
        first_of_month.setdefault(n[len(BACKUP_PREFIX):len(BACKUP_PREFIX) + 6], n)  # YYYYMM
    keep |= set(sorted(first_of_month.values())[-BACKUP_KEEP_MONTHLY:]) if BACKUP_KEEP_MONTHLY > 0 else set()
    removed = [n for n in names if n not in keep]
    for n in removed:
        store.delete(n)
        store.delete(n + ".sha256")
    return removed


def backup(label: str = "manual", record: bool = True) -> str:
    """Dump the DB, verify the dump, upload it with a checksum to the server-side store, rotate.
    Raises on any failure (after recording it in backup_runs)."""
    store = backup_store()
    run_id = None
    if record:
        with SessionLocal() as db:
            run = BackupRun(label=label, status="running")
            db.add(run)
            db.commit()
            run_id = run.id
    try:
        name = f"{BACKUP_PREFIX}{utcnow().strftime('%Y%m%dT%H%M%SZ')}_{label}{BACKUP_SUFFIX}"
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / name
            counts = _dump(path)
            _read_backup(path)  # proves the file is complete and readable before it is uploaded
            digest = _sha256(path)
            sha_path = Path(tmpdir) / (name + ".sha256")
            sha_path.write_text(f"{digest}  {name}\n")
            store.put(name, path)
            store.put(name + ".sha256", sha_path)
            size = path.stat().st_size
        removed = _rotate(store)
    except Exception as e:
        if run_id:
            with SessionLocal() as db:
                run = db.get(BackupRun, run_id)
                run.status, run.error, run.finished_at = "failed", f"{type(e).__name__}: {e}"[:2000], utcnow()
                db.commit()
        raise
    if run_id:
        with SessionLocal() as db:
            run = db.get(BackupRun, run_id)
            run.status, run.name, run.size_bytes = "ok", name, size
            run.row_counts, run.finished_at = json.dumps(counts), utcnow()
            db.commit()
    print(f"backup ok: {name} ({size} bytes, {counts})" + (f"; rotated out {len(removed)}" if removed else ""))
    return name


def restore(source: str) -> dict[str, int]:
    """Restore a backup into the CURRENT database, which must be migrated and completely empty.
    `source` is a backup name in the server-side store, or a local file path."""
    if _schema_state()[0] is None:
        raise RuntimeError("Target database has no schema yet: run python app.py migrate first.")
    with engine.connect() as conn:
        for name in BACKUP_TABLES:
            if conn.scalar(select(func.count()).select_from(Base.metadata.tables[name])):
                raise RuntimeError(f"Target database is not empty ({name} has rows). "
                                   "Restore only into a new, empty database.")
    with tempfile.TemporaryDirectory() as tmpdir:
        path = Path(source)
        if not path.exists():
            store, path = backup_store(), Path(tmpdir) / Path(source).name
            store.get(source, path)
            try:
                sha = Path(tmpdir) / "sha"
                store.get(source + ".sha256", sha)
                if sha.read_text().split()[0] != _sha256(path):
                    raise RuntimeError("checksum mismatch: the backup file is corrupted")
            except FileNotFoundError:
                print("warning: no checksum found for this backup")
        header, rows, counts = _read_backup(path)
    current, _ = _schema_state()
    if header["schema"] != current:
        raise RuntimeError(f"Backup schema {header['schema']} != database schema {current}. "
                           f"Restore into an empty DB migrated to that version: python app.py migrate {header['schema']}, "
                           "restore, then python app.py migrate.")
    tables = Base.metadata.tables
    with engine.begin() as conn:  # all or nothing
        for name in BACKUP_TABLES:
            t = tables[name]
            dt_cols = [c.name for c in t.columns if isinstance(c.type, DateTime)]
            batch = rows[name]
            for r in batch:
                for c in dt_cols:
                    if r.get(c):
                        r[c] = datetime.fromisoformat(r[c])
            for i in range(0, len(batch), 500):
                conn.execute(t.insert(), batch[i:i + 500])
        if not IS_SQLITE:  # move id sequences past the restored ids
            for name in BACKUP_TABLES:
                conn.execute(text(f"SELECT setval(pg_get_serial_sequence('{name}', 'id'), "
                                  f"COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM {name}"))
    print(f"restored {counts}")
    return counts


def list_backups() -> dict:
    with SessionLocal() as db:
        runs = db.scalars(select(BackupRun).order_by(BackupRun.id.desc()).limit(20)).all()
    stored = [n for n in backup_store().list() if n.endswith(BACKUP_SUFFIX)] if BACKUP_TARGET else []
    return {
        "target": BACKUP_TARGET or None,
        "stored": stored,
        "runs": [{"label": r.label, "status": r.status, "name": r.name, "size_bytes": r.size_bytes,
                  "row_counts": json.loads(r.row_counts) if r.row_counts else None, "error": r.error,
                  "started_at": r.started_at.isoformat(),
                  "finished_at": r.finished_at.isoformat() if r.finished_at else None} for r in runs],
    }


# ---------- backup scheduler (runs inside the server process) ----------
BACKUP_LOCK_ID = 74_210_001  # Postgres advisory lock: only one worker/instance backs up at a time


def _backup_due() -> bool:
    with SessionLocal() as db:
        last = db.scalar(select(func.max(BackupRun.finished_at)).where(BackupRun.status == "ok"))
    if last is None:
        return True
    if last.tzinfo is None:  # SQLite returns naive datetimes
        last = last.replace(tzinfo=timezone.utc)
    return (utcnow() - last).total_seconds() >= BACKUP_INTERVAL_HOURS * 3600


def _scheduled_backup() -> None:
    if IS_SQLITE:
        if _backup_due():
            backup("daily")
        return
    with engine.connect() as conn:
        if not conn.scalar(text("SELECT pg_try_advisory_lock(:k)"), {"k": BACKUP_LOCK_ID}):
            return  # another worker is on it
        try:
            if _backup_due():
                backup("daily")
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": BACKUP_LOCK_ID})
            conn.commit()


def _backup_loop(stop: threading.Event) -> None:
    # Check soon after start (catches up after a redeploy), then every 15 minutes.
    # A failed attempt is retried on the next check; failures are visible in /api/admin/backups.
    delay = 60
    while not stop.wait(delay):
        delay = 15 * 60
        try:
            _scheduled_backup()
        except Exception as e:
            print(f"scheduled backup failed: {type(e).__name__}: {e}", file=sys.stderr, flush=True)


@asynccontextmanager
async def lifespan(_app):
    check_schema()  # never serve against a schema the code doesn't match
    stop = threading.Event()
    if BACKUP_TARGET and os.getenv("BACKUP_SCHEDULE", "on") != "off":
        backup_store()  # fail fast on a misconfigured target
        threading.Thread(target=_backup_loop, args=(stop,), daemon=True, name="backup").start()
    yield
    stop.set()


app = FastAPI(title="Dashti Data Collector", docs_url="/api/docs", openapi_url="/api/openapi.json",
              lifespan=lifespan)


# ---------- auth ----------
def current_contributor(
    x_token: str | None = Header(default=None), db: Session = Depends(get_db)
) -> Contributor:
    if not x_token:
        raise HTTPException(401, "missing token")
    me = db.scalar(select(Contributor).where(Contributor.token == x_token))
    if not me:
        raise HTTPException(401, "unknown token")
    return me


def my_count(db: Session, me: Contributor) -> int:
    return db.scalar(select(func.count(Translation.id)).where(Translation.contributor_id == me.id)) or 0


# ---------- join ----------
class JoinIn(BaseModel):
    nickname: str = Field(min_length=1, max_length=40)
    region: str
    native: bool
    age_range: str
    consent: bool


@app.post("/api/join")
def join(body: JoinIn, db: Session = Depends(get_db)):
    if not body.consent:
        raise HTTPException(400, "consent required")
    if body.region not in REGIONS or body.age_range not in AGE_RANGES:
        raise HTTPException(400, "invalid region or age range")
    me = Contributor(
        token=secrets.token_urlsafe(24),
        nickname=body.nickname.strip(),
        region=body.region,
        native=body.native,
        age_range=body.age_range,
    )
    db.add(me)
    db.commit()
    return {"token": me.token, "nickname": me.nickname}


@app.get("/api/me")
def me_info(me: Contributor = Depends(current_contributor), db: Session = Depends(get_db)):
    return {"nickname": me.nickname, "region": me.region, "count": my_count(db, me)}


# ---------- task selection ----------
def _pick_sentence(db: Session, me: Contributor, kind: str) -> Sentence | None:
    """Least-translated active sentence of this kind that I haven't translated or skipped."""
    done = select(Translation.sentence_id).where(Translation.contributor_id == me.id)
    skipped = select(Skip.sentence_id).where(Skip.contributor_id == me.id)
    q = (
        select(Sentence)
        .where(Sentence.kind == kind, Sentence.active.is_(True),
               Sentence.id.not_in(done), Sentence.id.not_in(skipped))
        .order_by(Sentence.translation_count, func.random())
        .limit(1)
    )
    return db.scalars(q).first()


def _task_statement(db, me):
    s = _pick_sentence(db, me, "statement")
    if s:
        return {"type": "statement", "category": s.category,
                "items": [{"sentence_id": s.id, "fa_text": s.fa_text, "role": "statement"}]}


def _task_qa(db, me):
    q = _pick_sentence(db, me, "question")
    if not q:
        return None
    a = db.scalar(select(Sentence).where(Sentence.pair_id == q.pair_id, Sentence.kind == "answer"))
    if not a:
        return None
    return {"type": "qa", "category": q.category, "items": [
        {"sentence_id": q.id, "fa_text": q.fa_text, "role": "question"},
        {"sentence_id": a.id, "fa_text": a.fa_text, "role": "answer"},
    ]}


def _task_review(db, me):
    reviewed = select(Review.translation_id).where(Review.reviewer_id == me.id)
    t = db.scalars(
        select(Translation)
        .where(Translation.contributor_id != me.id,
               Translation.review_count < MAX_REVIEWS_PER_TRANSLATION,
               Translation.id.not_in(reviewed))
        .order_by(Translation.review_count, func.random())
        .limit(1)
    ).first()
    if t:
        s = db.get(Sentence, t.sentence_id)
        return {"type": "review", "translation_id": t.id, "fa_text": s.fa_text, "dashti_text": t.dashti_text}


PICKERS = {"statement": _task_statement, "qa": _task_qa, "review": _task_review}


@app.get("/api/task")
def next_task(me: Contributor = Depends(current_contributor), db: Session = Depends(get_db)):
    first = random.choices(list(TASK_WEIGHTS), weights=list(TASK_WEIGHTS.values()))[0]
    order = [first] + [k for k in ("statement", "qa", "review") if k != first]
    for kind in order:
        task = PICKERS[kind](db, me)
        if task:
            return task
    return {"type": "done"}


# ---------- submissions ----------
class Item(BaseModel):
    sentence_id: int
    dashti_text: str = Field(min_length=1, max_length=600)


class SubmitIn(BaseModel):
    items: list[Item] = Field(min_length=1, max_length=2)


@app.post("/api/translations")
def submit(body: SubmitIn, me: Contributor = Depends(current_contributor), db: Session = Depends(get_db)):
    for item in body.items:
        s = db.get(Sentence, item.sentence_id)
        if not s:
            raise HTTPException(404, "sentence not found")
        exists = db.scalar(select(Translation.id).where(
            Translation.sentence_id == s.id, Translation.contributor_id == me.id))
        if exists:
            continue
        db.add(Translation(sentence_id=s.id, contributor_id=me.id, dashti_text=item.dashti_text.strip()))
        s.translation_count += 1
    db.commit()
    return {"ok": True, "count": my_count(db, me)}


class SkipIn(BaseModel):
    sentence_ids: list[int] = Field(min_length=1, max_length=2)
    reason: Literal["skip", "unnatural"] = "skip"


@app.post("/api/skip")
def skip(body: SkipIn, me: Contributor = Depends(current_contributor), db: Session = Depends(get_db)):
    for sid in body.sentence_ids:
        if db.get(Sentence, sid) and not db.scalar(select(Skip.id).where(
                Skip.sentence_id == sid, Skip.contributor_id == me.id)):
            db.add(Skip(sentence_id=sid, contributor_id=me.id, reason=body.reason))
    db.commit()
    return {"ok": True}


class ReviewIn(BaseModel):
    translation_id: int
    verdict: Literal["up", "down", "edit", "skip"]  # skip = "not sure"; recorded but not counted
    edited_text: str | None = Field(default=None, max_length=600)


@app.post("/api/reviews")
def review(body: ReviewIn, me: Contributor = Depends(current_contributor), db: Session = Depends(get_db)):
    t = db.get(Translation, body.translation_id)
    if not t or t.contributor_id == me.id:
        raise HTTPException(400, "cannot review this translation")
    if body.verdict == "edit" and not (body.edited_text or "").strip():
        raise HTTPException(400, "edited_text required")
    if not db.scalar(select(Review.id).where(Review.translation_id == t.id, Review.reviewer_id == me.id)):
        db.add(Review(translation_id=t.id, reviewer_id=me.id, verdict=body.verdict,
                      edited_text=(body.edited_text or "").strip() or None))
        if body.verdict != "skip":
            t.review_count += 1
        db.commit()
    return {"ok": True}


# ---------- stats ----------
@app.get("/api/stats")
def stats(db: Session = Depends(get_db)):
    top = db.execute(
        select(Contributor.nickname, func.count(Translation.id).label("n"))
        .join(Translation, Translation.contributor_id == Contributor.id)
        .group_by(Contributor.id, Contributor.nickname)
        .order_by(func.count(Translation.id).desc())
        .limit(10)
    ).all()
    return {
        "translations": db.scalar(select(func.count(Translation.id))) or 0,
        "contributors": db.scalar(select(func.count(Contributor.id))) or 0,
        "sentences": db.scalar(select(func.count(Sentence.id)).where(Sentence.kind != "answer")) or 0,
        "leaderboard": [{"nickname": n, "count": c} for n, c in top],
    }


@app.get("/api/health")
def health():
    return {"ok": True}


# ---------- export (admin) ----------
def _votes(db: Session) -> dict[int, dict[str, int]]:
    out: dict[int, dict[str, int]] = {}
    for tid, verdict, n in db.execute(
        select(Review.translation_id, Review.verdict, func.count()).group_by(Review.translation_id, Review.verdict)
    ):
        out.setdefault(tid, {"up": 0, "down": 0, "edit": 0})[verdict] = n
    return out


def _export_pairs(db: Session):
    """One line per Persian→Dashti pair (incl. reviewer corrections). For continued pretraining / translation."""
    votes = _votes(db)
    rows = db.execute(
        select(Translation, Sentence, Contributor)
        .join(Sentence, Translation.sentence_id == Sentence.id)
        .join(Contributor, Translation.contributor_id == Contributor.id)
        .order_by(Translation.id)
    ).all()
    for t, s, c in rows:
        v = votes.get(t.id, {"up": 0, "down": 0, "edit": 0})
        yield {"source": "translation", "translation_id": t.id, "fa": s.fa_text, "dashti": t.dashti_text,
               "kind": s.kind, "category": s.category, "region": c.region, "native": c.native,
               "up": v["up"], "down": v["down"], "created_at": t.created_at.isoformat()}
    edits = db.execute(
        select(Review, Translation, Sentence, Contributor)
        .join(Translation, Review.translation_id == Translation.id)
        .join(Sentence, Translation.sentence_id == Sentence.id)
        .join(Contributor, Review.reviewer_id == Contributor.id)
        .where(Review.verdict == "edit")
    ).all()
    for r, t, s, c in edits:
        yield {"source": "review_edit", "translation_id": t.id, "fa": s.fa_text, "dashti": r.edited_text,
               "kind": s.kind, "category": s.category, "region": c.region, "native": c.native,
               "up": 0, "down": 0, "created_at": r.created_at.isoformat()}


def _export_chat(db: Session):
    """Dashti Q&A in chat format (question+answer translated by the same person). For SFT."""
    votes = _votes(db)
    rows = db.execute(
        select(Translation, Sentence, Contributor)
        .join(Sentence, Translation.sentence_id == Sentence.id)
        .join(Contributor, Translation.contributor_id == Contributor.id)
        .where(Sentence.kind.in_(["question", "answer"]))
    ).all()
    by_key: dict[tuple[str, int], dict] = {}
    for t, s, c in rows:
        entry = by_key.setdefault((s.pair_id, c.id), {"region": c.region, "native": c.native, "down": 0})
        entry[s.kind] = t.dashti_text
        entry["down"] += votes.get(t.id, {}).get("down", 0)
    for (pair_id, _), e in by_key.items():
        if "question" in e and "answer" in e:
            yield {"pair_id": pair_id, "region": e["region"], "native": e["native"], "down": e["down"],
                   "messages": [{"role": "user", "content": e["question"]},
                                {"role": "assistant", "content": e["answer"]}]}


@app.get("/api/export")
def export(key: str = Query(...), format: Literal["pairs", "chat"] = "pairs", db: Session = Depends(get_db)):
    if not secrets.compare_digest(key, ADMIN_KEY):
        raise HTTPException(403, "forbidden")
    gen = _export_pairs(db) if format == "pairs" else _export_chat(db)
    lines = [json.dumps(row, ensure_ascii=False) + "\n" for row in gen]
    return StreamingResponse(iter(lines), media_type="application/x-ndjson",
                             headers={"Content-Disposition": f'attachment; filename="dashti_{format}.jsonl"'})


# ---------- backups (admin) ----------
def require_admin(key: str = Query(...)) -> None:
    if not secrets.compare_digest(key, ADMIN_KEY):
        raise HTTPException(403, "forbidden")


@app.get("/api/admin/backups", dependencies=[Depends(require_admin)])
def admin_backups():
    """Backup history and what is currently stored on the server-side target."""
    return list_backups()


@app.post("/api/admin/backups", dependencies=[Depends(require_admin)])
def admin_backup_now():
    if not BACKUP_TARGET:
        raise HTTPException(409, "BACKUP_TARGET is not configured")
    try:
        return {"ok": True, "name": backup("manual")}
    except Exception as e:
        raise HTTPException(500, f"backup failed: {type(e).__name__}: {e}")


# ---------- frontend (mounted last so /api/* wins) ----------
app.mount("/", StaticFiles(directory=ROOT / "frontend", html=True), name="frontend")


# ---------- seeding ----------
def _add_sentence(db: Session, fa: str, kind: str, category: str, pair_id: str | None = None) -> bool:
    fa = " ".join(fa.split())
    if db.scalar(select(Sentence.id).where(Sentence.fa_text == fa, Sentence.kind == kind)):
        return False
    db.add(Sentence(fa_text=fa, kind=kind, category=category, pair_id=pair_id))
    return True


def seed(path: str) -> None:
    """Load a sentence bank into the DB. Existing sentences are skipped.

    File format:
    {
      "statements": [{"fa": "...", "category": "family"}],
      "qa":         [{"q": "...", "a": "...", "category": "daily"}]
    }
    """
    check_schema()
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    n_s = n_q = 0
    with SessionLocal() as db:
        for s in data.get("statements", []):
            n_s += _add_sentence(db, s["fa"], "statement", s.get("category", "general"))
        for qa in data.get("qa", []):
            pid = "qa_" + hashlib.md5(qa["q"].encode()).hexdigest()[:10]
            cat = qa.get("category", "general")
            if _add_sentence(db, qa["q"], "question", cat, pid):
                _add_sentence(db, qa["a"], "answer", cat, pid)
                n_q += 1
        db.commit()
    print(f"added {n_s} statements, {n_q} Q&A pairs")


def makemigration(message: str) -> None:
    """Autogenerate the next numbered migration from model changes. Always read it before applying."""
    from alembic import command
    n = len(list((MIGRATIONS_DIR / "versions").glob("[0-9][0-9][0-9][0-9]_*.py"))) + 1
    with engine.begin() as conn:
        command.revision(_alembic_config(conn), message=message, autogenerate=True, rev_id=f"{n:04d}")


USAGE = """usage:
  python app.py migrate [revision]      bring the DB schema up to date (backs up first if it has data)
  python app.py backup                  back up now to the server-side target (BACKUP_TARGET)
  python app.py backups                 list backup history and stored backups
  python app.py restore <name|file>     restore a backup into a new, EMPTY, migrated database
  python app.py seed [sentences.json]   load the sentence bank (safe to re-run)
  python app.py makemigration "msg"     create a migration after changing a model
serve: uvicorn app:app --reload --port 8000"""

if __name__ == "__main__":
    cmd, args = (sys.argv[1] if len(sys.argv) > 1 else ""), sys.argv[2:]
    if cmd == "migrate":
        migrate(args[0] if args else "head")
    elif cmd == "backup":
        check_schema()
        backup("manual")
    elif cmd == "backups":
        print(json.dumps(list_backups(), indent=2, ensure_ascii=False))
    elif cmd == "restore" and args:
        restore(args[0])
    elif cmd == "seed":
        seed(args[0] if args else str(ROOT / "data" / "sentences.json"))
    elif cmd == "makemigration" and args:
        makemigration(args[0])
    else:
        print(USAGE)
