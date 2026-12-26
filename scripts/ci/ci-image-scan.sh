#!/usr/bin/env bash
# Bloqueante: Trivy sobre imagen Docker. Uso: IMAGE=repo:tag ./ci-image-scan.sh
set -euo pipefail
# shellcheck source=_lib.sh
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

IMAGE="${IMAGE:-}"
[[ -n "$IMAGE" ]] || die "Exportá IMAGE=nombre:tag"

step "Image scan (trivy) ${IMAGE}"

SEVERITY="${TRIVY_SEVERITY:-HIGH,CRITICAL}"

if command -v trivy >/dev/null 2>&1; then
  trivy image --exit-code 1 --severity "$SEVERITY" --ignore-unfixed "$IMAGE"
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
    aquasec/trivy:0.58.1 image --exit-code 1 --severity "$SEVERITY" --ignore-unfixed "$IMAGE"
else
  die "Necesito trivy o docker para image scan."
fi

echo "${c_grn}OK${c_rst} image scan"
