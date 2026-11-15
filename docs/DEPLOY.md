# Deploying to vm-mini

Same setup as the other aura apps (see `aura-apps/CLAUDE.md`), with one difference: the images
are built on GitHub's runner and shipped with `docker save`/`docker load`, because `next build`
is too heavy for the shared server. Nothing is built on vm-mini and the server needs no git.

| | |
|---|---|
| Domain | `dashti-datacollector.auraapps.org` |
| Host port | `4161` (`APP_PORT`; check it's still free first) |
| App folder | `/var/www/dashti-collector` (`.env` + `docker-compose.yml` only) |
| Backups | `/var/www/dashti-collector-backups` (`BACKUP_DIR`) |
| Branch | `main` |

> **Before sharing the link:** check that the site opens from an Iranian connection
> **without a VPN** (a few ISPs, mobile and home). The project rules originally aimed at an
> Iranian host (Liara / ArvanCloud) for this reason. The compose file runs on any Docker host,
> so moving later only means changing `deploy.yml`'s target.

## One-time setup

**Server** (prompt must read `arash@vm-mini`). Check the port is free:

```bash
ss -tln | grep 4161; grep -E "APP_PORT|WEB_PORT" /var/www/*/.env
```

Folders (the backup container runs as uid 999):

```bash
sudo mkdir -p /var/www/dashti-collector /var/www/dashti-collector-backups && sudo chown arash:arash /var/www/dashti-collector && sudo chown 999:999 /var/www/dashti-collector-backups
```

Secrets file; type the real values in `nano`, never through chat:

```bash
nano /var/www/dashti-collector/.env
```

```
APP_PORT=4161
DB_USERNAME=dashti
DB_PASSWORD=<openssl rand -hex 24>
DB_NAME=dashti
ADMIN_API_KEY=<openssl rand -hex 32>
BACKUP_DIR=/var/www/dashti-collector-backups
```

Never change `DB_PASSWORD` after the first deploy (the volume keeps the first one).

nginx (`zz-` keeps pose-ai-backend the default site). Run this `tee` once only; certbot edits the file afterwards:

```bash
sudo tee /etc/nginx/sites-available/zz-dashti-collector >/dev/null <<'EOF'
server {
    listen 80;
    server_name dashti-datacollector.auraapps.org;
    client_max_body_size 2m;
    location / {
        proxy_pass http://127.0.0.1:4161;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
```

```bash
sudo ln -s /etc/nginx/sites-available/zz-dashti-collector /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx
```

DNS: Cloudflare A record `dashti-datacollector` → `82.25.174.93`, **DNS only** (grey cloud). Then:

```bash
sudo certbot --nginx -d dashti-datacollector.auraapps.org
```

**Laptop**: a deploy key for this repo:

```powershell
ssh-keygen -t ed25519 -f "$HOME\.ssh\dashti_collector_ci" -N '""' -C dashti-collector-ci
```

Add the `.pub` to `~/.ssh/authorized_keys` on the server. GitHub repo secrets:
`SERVER_HOST` = `82.25.174.93`, `SERVER_USER` = `arash`,
`SSH_PRIVATE_KEY` (copy with `Get-Content "$HOME\.ssh\dashti_collector_ci" -Raw | Set-Clipboard`),
`SSH_KNOWN_HOSTS` = the same line as the other apps (its label must equal `SERVER_HOST`).

## Deploys

Push to `main`. `deploy.yml` runs CI, then: build images → upload → `docker load` → start db and
db-backup → **back up** → `up -d --wait` → `/api/health`. During `up`, the one-shot `migrate` service
runs migrations and the seed (adds only new prompts); the API is only replaced if it succeeds.

> Another server without CI? The stack also runs from a plain clone with
> `docker compose up -d --build` (see README, "Run it with Docker only"), with optional Caddy HTTPS.

## Backups and restore

`db-backup` dumps daily (14 daily, 8 weekly, 12 monthly) into `BACKUP_DIR`, and the deploy dumps
before every migration. Also copy the folder off the server now and then.

Backup now:

```bash
cd /var/www/dashti-collector && docker compose exec -T db-backup /backup.sh
```

Restore drill (into a scratch database, then compare counts):

```bash
cd /var/www/dashti-collector && docker compose exec -T db psql -U dashti -d dashti -c "CREATE DATABASE restore_check"
```
```bash
gunzip -c /var/www/dashti-collector-backups/last/dashti-latest.sql.gz | docker compose exec -T db psql -U dashti -d restore_check -v ON_ERROR_STOP=1 -q
```
```bash
docker compose exec -T db psql -U dashti -d restore_check -c "select count(*) from translations"
```

A real restore goes into the main database only after stopping `api` and making one more backup.

## Rollback

Images of the last 3 deploys stay on the server (`docker images dashti-api`). To go back:

```bash
cd /var/www/dashti-collector && docker tag dashti-api:<sha> dashti-api:latest && docker tag dashti-web:<sha> dashti-web:latest && docker compose up -d --no-build --wait
```

Migrations are not rolled back automatically. If the bad deploy migrated, restore from the
pre-deploy backup instead.
