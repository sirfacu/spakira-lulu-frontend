#!/usr/bin/env bash
# Shared helpers for Spa Kira CI scripts (copy under scripts/ci/ in product repos).
set -euo pipefail

CI_SCRIPTS_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Product repo root (scripts/ci -> ../..)
REPO_ROOT="$(cd "${CI_SCRIPTS_ROOT}/../.." && pwd)"
# Workspace kirajiro when repos are siblings under kirajiro/
WORKSPACE_ROOT="$(cd "${REPO_ROOT}/.." && pwd)"

c_red=$'\033[31m'; c_grn=$'\033[32m'; c_yel=$'\033[33m'; c_dim=$'\033[2m'; c_rst=$'\033[0m'
step() { echo "${c_grn}==>${c_rst} $*"; }
warn() { echo "${c_yel}!! ${c_rst} $*" >&2; }
die()  { echo "${c_red}ERROR:${c_rst} $*" >&2; exit 1; }

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Falta comando: $1"
}

resolve_repo_dir() {
  if [[ -n "${REPO_DIR:-}" ]]; then
    cd "$REPO_DIR" && pwd
    return
  fi
  # Default: product repo root when invoked from scripts/ci
  echo "$REPO_ROOT"
}
