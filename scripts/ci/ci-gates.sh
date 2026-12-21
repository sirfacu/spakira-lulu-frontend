#!/usr/bin/env bash
# Corre todos los gates bloqueantes (sin build/deploy).
# COMPONENT=api|front REPO_DIR=... ./ci-gates.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=_lib.sh
source "${ROOT}/_lib.sh"

REPO_DIR="$(resolve_repo_dir)"
export REPO_DIR
COMPONENT="${COMPONENT:-}"
if [[ -z "$COMPONENT" ]]; then
  if [[ -f "${REPO_DIR}/requirements.txt" ]]; then COMPONENT=api
  elif [[ -f "${REPO_DIR}/package.json" ]]; then COMPONENT=front
  else die "Exportá COMPONENT=api|front"
  fi
fi
export COMPONENT

step "Gates CI para ${COMPONENT} @ ${REPO_DIR}"
bash "${ROOT}/ci-secret-scan.sh"
bash "${ROOT}/ci-unit-tests.sh"
bash "${ROOT}/ci-dep-audit.sh"
bash "${ROOT}/ci-sast.sh"
echo "${c_grn}OK${c_rst} todos los gates de código"
