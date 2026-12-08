# Dashti Collector

A site where native Dashti speakers translate Persian sentences into their own Dashti, answer
Q&A pairs, and review each other's work. The data trains a Dashti language model
(see the sibling repo `South-Dashti-dialect`).

```
backend/    NestJS 11 + TypeORM + PostgreSQL API      → /api/*,  docs at /api/docs
frontend/   Next.js 16 site (Persian, RTL, mobile)     → proxies /api/* to the API
docker-compose.yml            db + migrate + api + web + daily db-backup (ready images)
docker-compose.override.yml   build sections, used automatically in a git clone
.github/workflows/            ci.yml (checks), deploy.yml (publishes images, deploys vm-mini)
```

## How it works

- **Contributors are anonymous**: nickname, region, native-speaker flag, consent. The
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

## Run on a server

Needs only Docker with Compose v2 on a Linux server: no Node and no Postgres on the host. Pick
one of the two ways below. Both run the same stack: Postgres, a one-shot `migrate` job (creates
the schema and loads the sentence bank), the API, the site and a daily database backup.

### Way 1: ready images (recommended, no code on the server)

The server gets only `docker-compose.yml` and `.env`. The images are pulled from
`ghcr.io/arash1kazemi/dashti-datacollector-api` and `dashti-datacollector-web`, which CI publishes on every push to `main`.

```bash
mkdir -p ~/dashti && cd ~/dashti
```
```bash
curl -fsSLO https://raw.githubusercontent.com/Arash1Kazemi/SouthDashti-dataCollector/main/docker-compose.yml
```
```bash
curl -fsSL -o .env https://raw.githubusercontent.com/Arash1Kazemi/SouthDashti-dataCollector/main/.env.example
```

Fill in `.env` (see [Settings](#settings) below), then:

```bash
mkdir -p backups && sudo chown 999:999 backups
```
```bash
docker compose pull && docker compose up -d --wait
```

**Automatic updates**: the production server updates itself on every push to `main`. After the
checks and images, the `deploy` job in `.github/workflows/deploy.yml` sends `docker-compose.yml`
and runs `scripts/deploy.sh` there over SSH. If the new version isn't healthy, it rolls back to the
one before and the run fails. `latest` moves only after a good deploy. It needs the secrets and
the variable listed at the top of `deploy.yml`.

**Update by hand** (any other server; data is kept, the migrate job applies new migrations and
adds new sentences):

```bash
curl -fsSLO https://raw.githubusercontent.com/Arash1Kazemi/SouthDashti-dataCollector/main/docker-compose.yml && docker compose pull && docker compose up -d --wait
```

**Roll back**: set `IMAGE_TAG` in `.env` to an older commit's full sha (from the repo's commit
list on GitHub), then `docker compose pull && docker compose up -d --wait`.

### Way 2: clone and build on the server

The server builds both images from the source: slower, and the site's `next build` needs a fair
amount of RAM, so a very small server may struggle.

```bash
git clone https://github.com/Arash1Kazemi/SouthDashti-dataCollector.git && cd SouthDashti-dataCollector
```
```bash
cp .env.example .env
```

Fill in `.env` (see [Settings](#settings) below), then:

```bash
mkdir -p backups && sudo chown 999:999 backups
```
```bash
docker compose up -d --build --wait
```

`docker-compose.override.yml` in the clone adds the build sections, so `--build` builds from this
source. **Update**: `git pull && docker compose up -d --build --wait`.

### Settings

In `.env`, set at least:

| Variable | What to put |
|---|---|
| `DB_PASSWORD` | `openssl rand -hex 24`. Never change it after the first start: the database keeps the first one. |
| `ADMIN_API_KEY` | `openssl rand -hex 32`. The key for the `/admin` page. |
| `APP_PORT` | A free port on the server, e.g. `8080`. The site listens on `127.0.0.1:<APP_PORT>`. |

Leave `BACKUP_DIR=./backups` (the folder created above) or point it at a folder outside the app
folder. Wrap values containing `$` in single quotes.

### Make it public

- **Server already runs nginx (or another proxy):** proxy your domain to `127.0.0.1:<APP_PORT>`
  and add HTTPS there (e.g. certbot).
- **Nothing on ports 80/443 yet:** point the domain's DNS A record at the server, set `DOMAIN` in
  `.env`, open ports 80 and 443, and add `--profile https` to the `up` command, e.g.
  `docker compose --profile https up -d --wait`. Caddy gets a Let's Encrypt certificate and serves
  the site over HTTPS.

Then open the site; the admin page is `/admin` with your `ADMIN_API_KEY`.

### Useful commands

```bash
docker compose ps
```
```bash
docker compose logs -f api
```
```bash
docker compose exec -T db-backup /backup.sh
```

Backups land in `BACKUP_DIR` (daily, weekly and monthly folders). Every `up` also dumps the
database into `BACKUP_DIR/pre-deploy/` before migrations run (kept 30 days); if that dump fails,
the migration and the new API don't start. **Never run
`docker compose down -v`**: `-v` deletes the database volume with all contributions.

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
