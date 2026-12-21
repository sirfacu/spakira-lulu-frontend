#!/usr/bin/env bash
# Bloqueante: vulnerabilidades HIGH/CRITICAL en dependencias.
# COMPONENT=api|front (o auto-detect)
set -euo pipefail
# shellcheck source=_lib.sh
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

REPO_DIR="$(resolve_repo_dir)"
cd "$REPO_DIR"

COMPONENT="${COMPONENT:-}"
if [[ -z "$COMPONENT" ]]; then
  if [[ -f requirements.txt ]]; then COMPONENT=api
  elif [[ -f package.json ]]; then COMPONENT=front
  else die "No detecto COMPONENT (api|front). Exportá COMPONENT=..."
  fi
fi

step "Dependency audit (${COMPONENT}) en ${REPO_DIR}"

case "$COMPONENT" in
  api|backend)
    require_cmd python3
    if [[ ! -d .venv ]]; then
      python3 -m venv .venv
    fi
    # shellcheck disable=SC1091
    source .venv/bin/activate
    pip install -q -U pip pip-audit
    pip install -q -r requirements.txt
    if [[ -f requirements-dev.txt ]]; then
      pip install -q -r requirements-dev.txt
    fi
    pip-audit --progress-spinner off --strict || die "pip-audit encontró vulnerabilidades (fail closed)."
    ;;
  front|frontend)
    require_cmd npm
    if [[ -f package-lock.json ]]; then
      npm ci
    else
      die "Frontend sin package-lock.json: usá npm ci con lockfile."
    fi
    npm audit --audit-level=high || die "npm audit HIGH/CRITICAL (fail closed)."
    ;;
  *)
    die "COMPONENT desconocido: ${COMPONENT}"
    ;;
esac

echo "${c_grn}OK${c_rst} dependency audit"
