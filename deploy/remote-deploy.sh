#!/usr/bin/env bash
# Runs on the server, called by the deploy job in .github/workflows/backend.yml:
#
#   echo <registry token> | bash /opt/pehchaan/remote-deploy.sh <git sha> <github user>
#
# Pulls that commit's image, restarts the backend on it, and waits until /health reports the database
# connected. If the new version doesn't come up, it goes back to the previous one and fails the job.
set -euo pipefail
cd /opt/pehchaan

TAG="${1:?usage: remote-deploy.sh <tag> <registry user>}"
REGISTRY_USER="${2:?usage: remote-deploy.sh <tag> <registry user>}"
REPO=ghcr.io/apoorv012/pehchaan-backend

[[ -f .env ]] || { echo "::error::/opt/pehchaan/.env is missing (deploy/README.md step 3)"; exit 1; }

# Own registry login, kept apart from ~/.docker: VoiceMitra's deploy logs in and out of ghcr.io there too,
# and the two must not undo each other's login if they run at the same time.
export DOCKER_CONFIG=/opt/pehchaan/.docker
install -d -m 700 "$DOCKER_CONFIG"
docker login ghcr.io -u "$REGISTRY_USER" --password-stdin >/dev/null
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT

PREVIOUS="$(cat .deployed-tag 2>/dev/null || true)"

# Keep only the current and previous images: tagged images are never pruned, and the server is shared.
remove_old_images() {
  local tag
  docker image ls "$REPO" --format '{{.Tag}}' | while read -r tag; do
    [[ "$tag" == "$TAG" || "$tag" == "$PREVIOUS" || "$tag" == "<none>" ]] && continue
    docker image rm "$REPO:$tag" >/dev/null || true
  done
}

# /health answers 200 as soon as the server listens; "db":true means MongoDB is connected too.
wait_ready() {
  local body
  for _ in $(seq 1 45); do
    body="$(curl -fsS --max-time 3 http://127.0.0.1:4000/health 2>/dev/null || true)"
    if [[ "$body" == *'"db":true'* ]]; then echo "$body"; return 0; fi
    sleep 2
  done
  return 1
}

echo "== deploying $TAG (previous: ${PREVIOUS:-none})"
IMAGE_TAG="$TAG" docker compose pull api
IMAGE_TAG="$TAG" docker compose up -d --remove-orphans

if wait_ready; then
  echo "$TAG" > .deployed-tag
  remove_old_images
  echo "== $TAG is live"
  exit 0
fi

# Keep the backend's log on the server rather than in the job log.
LOG="failed-deploy-$(date -u +%Y%m%dT%H%M%SZ).log"
(umask 077; docker compose logs --no-color --tail 200 api > "$LOG" 2>&1) || true
echo "::error::$TAG did not become ready. Its log is on the server: /opt/pehchaan/$LOG"
if [[ -n "$PREVIOUS" ]]; then
  echo "== rolling back to $PREVIOUS"
  IMAGE_TAG="$PREVIOUS" docker compose up -d --remove-orphans
  wait_ready || echo "::error::the previous version $PREVIOUS is not ready either"
fi
exit 1
