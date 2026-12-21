#!/usr/bin/env bash
# Unit tests (+ lint frontend). COMPONENT=api|front
set -euo pipefail
# shellcheck source=_lib.sh
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

REPO_DIR="$(resolve_repo_dir)"
cd "$REPO_DIR"

COMPONENT="${COMPONENT:-}"
if [[ -z "$COMPONENT" ]]; then
  if [[ -f requirements.txt ]]; then COMPONENT=api
  elif [[ -f package.json ]]; then COMPONENT=front
  else die "No detecto COMPONENT."
  fi
fi

step "Unit tests (${COMPONENT}) en ${REPO_DIR}"

case "$COMPONENT" in
  api|backend)
    if [[ ! -d .venv ]]; then
      python3 -m venv .venv
      # shellcheck disable=SC1091
      source .venv/bin/activate
      pip install -q -r requirements.txt
      [[ -f requirements-dev.txt ]] && pip install -q -r requirements-dev.txt
    else
      # shellcheck disable=SC1091
      source .venv/bin/activate
    fi
    ./scripts/run-unit-tests.sh
    ;;
  front|frontend)
    if [[ -f package-lock.json ]]; then
      npm ci
    else
      npm install
    fi
    npm run lint
    ./scripts/run-unit-tests.sh
    npm run build
    ;;
  *)
    die "COMPONENT desconocido: ${COMPONENT}"
    ;;
esac

echo "${c_grn}OK${c_rst} unit tests"
