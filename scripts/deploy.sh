#!/usr/bin/env bash
# Runs ON THE SERVER, inside the stack folder (/var/www/dashti-collector), which holds only
# docker-compose.yml and .env. CI pipes it over SSH:
#   ssh server "cd /var/www/dashti-collector && IMAGE_TAG=<commit> bash -s" < scripts/deploy.sh
#
# `up` runs the stack's own order: pre-migrate-backup (a fresh dump) -> migrate (migrations
# and the seed) -> api -> web. If the dump or a migration fails, the running API and site
# are not replaced.
#
# Exit 0: the new version is up and healthy. Exit 1: the stack was rolled back to the
# version that ran before (or there was none to roll back to).
set -euo pipefail

: "${IMAGE_TAG:?IMAGE_TAG must be the commit tag to deploy}"
export IMAGE_TAG

# The tag running now is the rollback target. Empty on the first deploy.
PREVIOUS_TAG="$(docker compose ps api --format '{{.Image}}' 2>/dev/null | head -n 1 | sed -n 's/.*://p')"
echo "==> Running now: ${PREVIOUS_TAG:-nothing}"

echo "==> Pulling $IMAGE_TAG"
# Only this app's images (ghcr.io). Postgres and the backup image come through the Docker
# Hub mirrors, which fail now and then; they are already on the server.
docker compose pull --quiet api web

echo "==> Backup, migrations, then $IMAGE_TAG"
if docker compose up -d --wait --wait-timeout 300 --remove-orphans; then
    docker compose logs migrate | grep -E "executed successfully|No migrations|Seed:" || true
    docker compose ps
    # Free disk: unused images of this app only, older than a week. Older versions are
    # still in GHCR for a rollback.
    if [ -n "${IMAGE_SOURCE:-}" ]; then
        docker image prune -af --filter "label=org.opencontainers.image.source=$IMAGE_SOURCE" --filter "until=168h" >/dev/null
    fi
    echo "==> Deployed $IMAGE_TAG"
    exit 0
fi

echo "!! $IMAGE_TAG is not healthy. Last logs:"
docker compose logs --tail 40 pre-migrate-backup migrate api web || true
if [ -z "$PREVIOUS_TAG" ] || [ "$PREVIOUS_TAG" = "$IMAGE_TAG" ]; then
    echo "!! No earlier version to roll back to. Check the server."
    exit 1
fi
echo "==> Rolling back to $PREVIOUS_TAG"
if IMAGE_TAG="$PREVIOUS_TAG" docker compose up -d --wait --wait-timeout 300; then
    echo "==> Rolled back. The site runs $PREVIOUS_TAG again."
else
    echo "!! Rollback is not healthy either. Check the server."
fi
exit 1
