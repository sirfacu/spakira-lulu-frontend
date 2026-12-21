#!/usr/bin/env bash
# Bloqueante: secretos en plaintext (Gitleaks).
set -euo pipefail
# shellcheck source=_lib.sh
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

REPO_DIR="$(resolve_repo_dir)"
cd "$REPO_DIR"

step "Secret scan (gitleaks) en ${REPO_DIR}"

if command -v gitleaks >/dev/null 2>&1; then
  gitleaks detect --source "$REPO_DIR" --verbose --redact --exit-code 1
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v "${REPO_DIR}:/repo:ro" zricethezav/gitleaks:v8.21.2 \
    detect --source /repo --verbose --redact --exit-code 1
else
  die "Necesito gitleaks o docker para el secret scan."
fi

echo "${c_grn}OK${c_rst} secret scan limpio"
