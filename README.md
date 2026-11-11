# Dashti LLM — Data Collector

Single-page site for collecting Persian → Dashti translations (statements, Q&A pairs, peer reviews) for fine-tuning the Dashti language model.

## Structure

```
app.py         whole backend in one file: DB, models, API, migrations/backup/restore/seed CLI, backup scheduler
migrations/    Alembic migrations (the ONLY way the schema changes)
smoke_test.py  end-to-end test against a running server
frontend/      index.html, style.css, app.js, fonts/ (RTL, mobile-first, light-only, no external CDNs)
data/          sentences.json (sentence bank), dashti.db (local SQLite, git-ignored)
```

## Run locally

```bash
uv venv -p 3.12 .venv && uv pip install -r requirements.txt
.venv/bin/python app.py migrate                  # create / update the schema
.venv/bin/python app.py seed                     # load data/sentences.json (safe to re-run)
.venv/bin/uvicorn app:app --reload --port 8000
# open http://localhost:8000   ·   API docs: http://localhost:8000/api/docs
```

The server refuses to start if the database schema is behind the code; run `migrate`.

## Environment variables

| Name | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | SQLite in `data/` | PostgreSQL URL in production |
| `ADMIN_KEY` | `dev-admin-key` | Protects `/api/export` |
| `APP_ENV` | `development` | Set `production` on the server: the app then refuses to start on SQLite or with the default `ADMIN_KEY` |
| `BACKUP_TARGET` | — | `s3` (object storage) or `dir` (persistent disk). **Required in production** |
| `BACKUP_S3_ENDPOINT` / `_BUCKET` / `_ACCESS_KEY` / `_SECRET_KEY` | — | S3-compatible storage (Liara / ArvanCloud object storage) |
| `BACKUP_S3_REGION` / `_PREFIX` / `_ADDRESSING` | `us-east-1` / `dashti-backups/` / `path` | Only if the provider needs them |
| `BACKUP_DIR` | — | For `BACKUP_TARGET=dir`: a disk mounted on the server (not the container's own disk) |
| `BACKUP_INTERVAL_HOURS` | `24` | How often the server backs up |
| `BACKUP_KEEP_RECENT` / `BACKUP_KEEP_MONTHLY` | `30` / `24` | Rotation: newest N, plus the first backup of each of the last N months |
| `BACKUP_SCHEDULE` | `on` | `off` disables the in-app scheduler (manual/admin backups still work) |

## Data safety

**Backups run on the server, inside the app.** With `BACKUP_TARGET` set, the running server checks every 15 minutes and backs up once every `BACKUP_INTERVAL_HOURS`. It also checks about a minute after each start or redeploy. With several workers, a Postgres advisory lock makes sure only one of them backs up.

Each backup goes through these steps:

1. Takes a consistent snapshot of all data tables.
2. Writes it as gzipped JSON lines with a header (schema version) and a footer (row counts).
3. Re-reads the file to verify it.
4. Uploads it with a `.sha256` next to it.
5. Rotates old backups.

Nothing is written to anyone's laptop; files go to object storage or a mounted disk. Every attempt, including failures, is recorded in the `backup_runs` table.

```
GET  /api/admin/backups?key=ADMIN_KEY   # history + what's stored
POST /api/admin/backups?key=ADMIN_KEY   # back up now
```

From a shell on the server: `python app.py backup`, `python app.py backups`.

**Schema changes.** Edit the model in `app.py`, then:

```bash
.venv/bin/python app.py makemigration "add X to Y"   # review the generated file in migrations/versions/
.venv/bin/python app.py migrate                      # backs up first if the DB has data; in production refuses without BACKUP_TARGET
```

Never drop or recreate tables. The baseline migration refuses to downgrade.

**Restore (practise this).** Point `DATABASE_URL` at a new, empty database, then:

```bash
python app.py migrate                   # or: migrate <version> for a backup from an older schema
python app.py restore dashti_<timestamp>_daily.jsonl.gz
```

`restore` refuses a non-empty database and refuses a file whose checksum or row counts don't match. It inserts everything in one transaction and fixes the Postgres id sequences. Switching the app to the restored DB is a manual `DATABASE_URL` change.

**Also:** turn on the provider's own database backups in the Liara / ArvanCloud panel as a second, independent layer.

## Export training data

```
GET /api/export?key=ADMIN_KEY&format=pairs   # Persian→Dashti pairs (+ reviewer edits), JSONL
GET /api/export?key=ADMIN_KEY&format=chat    # Dashti Q&A in chat format for SFT, JSONL
```

Each line carries `region`, `native` and vote counts (`up`/`down`) so low-quality rows can be filtered before training.

## Task mix

`TASK_WEIGHTS` in `app.py`: 50% statements, 35% Q&A, 15% peer review. Each sentence is served to whoever needs it most (lowest `translation_count` first), so coverage stays even.
