# Dashti Collector

A site where native Dashti speakers translate Persian sentences into their own Dashti, answer
Q&A pairs, and review each other's work. The data trains a Dashti language model
(see the sibling repo `South-Dashti-dialect`).

```
backend/    NestJS 11 + TypeORM + PostgreSQL API      → /api/*,  docs at /api/docs
frontend/   Next.js 16 site (Persian, RTL, mobile)     → proxies /api/* to the API
docker-compose.yml   db + api + web + daily db-backup
.github/workflows/   ci.yml (checks) and deploy.yml (vm-mini)
docs/DEPLOY.md       server setup, deploys, backups, restore, rollback
```

## How it works

- **Contributors are anonymous**: nickname, region, native-speaker flag, age range, consent. The
  browser keeps a random token; the server stores only its sha256.
- **Tasks**: 50% statements, 35% Q&A (question and answer both translated), 15% review. The
  least-translated prompt is served first, so coverage stays even. Contributors can pick a type.
- **Reviews**: only native speakers, and only translations from **their own region**, so one
  variety never down-votes another. Verdicts: up / down / edit (edit saves a corrected text).
- **Skips**: "skip" (not sure) or "not natural in Dashti". The admin page lists the most-flagged
  prompts so they can be reworded or deactivated.
- **Region is on every row.** The current data is western Dashti (Shahniya, Bord Khun). Never
  merge regions without checking.

## Run locally

Needs Node 22 and a Postgres 16. Quickest Postgres:

```bash
docker run -d --name dashti-pg-dev -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=dashti -p 5433:5432 postgres:16-alpine
```

API (port 4100):

```bash
cd backend && cp .env.example .env && npm install
```
```bash
npm run migration:run && npm run seed && npm run start:dev
```

Site (port 3000, proxies `/api` to `localhost:4100`):

```bash
cd frontend && npm install && npm run dev
```

Admin page: http://localhost:3000/admin with the `ADMIN_API_KEY` from `backend/.env`.

### Whole stack in Docker

```bash
cp .env.example .env
```
```bash
docker compose build && docker compose up -d --wait db && docker compose run --rm --no-deps api npm run migration:run:prod && docker compose run --rm --no-deps api node dist/seed.js && docker compose up -d --wait
```

Open http://localhost:8080 (`APP_PORT`).

## Tests

```bash
cd backend && npm run lint:check && npm test
```

E2E runs the whole contributor → review → export flow against a real, migrated and seeded database.
Point it at a throwaway database, never the dev one:

```bash
cd backend && DB_NAME=dashti_test npm run test:e2e
```

```bash
cd frontend && npm run lint && npm run typecheck && npm run build
```

CI runs all of these on every PR, plus a check that the entities match the migrations.

## Schema changes

Never `synchronize`. Edit the entity, then generate and review a migration:

```bash
cd backend && npm run migration:generate -- src/migrations/AddSomething
```

The deploy backs up the database before running migrations.

## Prompt bank

`backend/data/sentences.json` (`statements: [{fa, category}]`, `qa: [{q, a, category}]`). The seed
adds only new prompts and runs on every deploy, so adding sentences is: edit the file, push.
The admin page can also import a JSON file of the same shape.

## Exports (admin)

`GET /api/admin/export?format=…[&region=…]` with header `x-admin-key`, or the buttons on `/admin`.

| format | what |
|---|---|
| `pairs` | JSONL, one Persian→Dashti pair per line; peer edits as extra lines (`source: peer_edit`) |
| `chat` | JSONL chat turns from Q&A for SFT; a down-voted original is replaced by its edit |
| `curated-sentences` | CSV with the columns of `South-Dashti-dialect/data/curated/sentences.csv` |
| `curated-conversations` | CSV like `conversations.csv` (each Q&A = two turns) |
| `curated-speakers` | CSV like `speakers.csv` |

Every row carries `region`, vote counts and `verified` (at least one up vote, no down votes)
so weak rows can be filtered before training.

## Rules

- Never invent Dashti text (examples, guide samples, test data). Use a `TODO(Ash)` instead.
- No real names or contact details, ever.
- No external CDNs or fonts: contributors are in Iran. Vazirmatn is self-hosted.
