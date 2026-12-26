#!/usr/bin/env bash
# Bloqueante: Semgrep (SAST). Si no hay semgrep ni docker, falla.
set -euo pipefail
# shellcheck source=_lib.sh
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

REPO_DIR="$(resolve_repo_dir)"
cd "$REPO_DIR"

step "SAST (semgrep) en ${REPO_DIR}"

CONFIG="${SEMGREP_CONFIG:-p/owasp-top-ten}"

if command -v semgrep >/dev/null 2>&1; then
  semgrep scan --config "$CONFIG" --error --quiet .
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v "${REPO_DIR}:/src:ro" returntocorp/semgrep:1.97.0 \
    semgrep scan --config "$CONFIG" --error --quiet /src
else
  die "Necesito semgrep o docker para SAST."
fi

echo "${c_grn}OK${c_rst} SAST"
