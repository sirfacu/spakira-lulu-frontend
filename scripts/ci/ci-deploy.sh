#!/usr/bin/env bash
#
# Deploy CI-apto para Spa Kira.
#
#   MODE=auto|localstack|dry-run|deploy COMPONENT=api|front REPO_DIR=/path ./ci-deploy.sh
#
# Política de rama (bloqueante):
#   - ref != main  → SOLO LocalStack (registry + SSM/S3). MODE=deploy → ERROR.
#   - ref == main  → MODE=deploy = AWS real; MODE=localstack|dry-run sigue permitido.
#
# auto: non-main → localstack; main → dry-run (no despliega AWS sin MODE=deploy explícito).
#
set -euo pipefail
# shellcheck source=_lib.sh
source "$(cd "$(dirname "$0")" && pwd)/_lib.sh"

MODE="${MODE:-auto}"
COMPONENT="${COMPONENT:-}"
REPO_DIR="$(resolve_repo_dir)"
cd "$REPO_DIR"

AWS_REGION="${AWS_REGION:-us-east-1}"
SPAKIRA_ACCOUNT_ID="${SPAKIRA_ACCOUNT_ID:-652310866363}"
SPAKIRA_ROLE_ARN="${SPAKIRA_ROLE_ARN:-arn:aws:iam::${SPAKIRA_ACCOUNT_ID}:role/OrganizationAccountAccessRole}"
AWS_PROFILE="${AWS_PROFILE:-e-mac-root}"
LOCAL_REGISTRY="${LOCAL_REGISTRY:-127.0.0.1:5000}"
LOCALSTACK_URL="${LOCALSTACK_URL:-http://127.0.0.1:4566}"
DOCKERFILE="${DOCKERFILE:-Dockerfile}"
DOCKER_PLATFORM="${DOCKER_PLATFORM:-linux/amd64}"
WAIT_FOR_STABLE="${WAIT_FOR_STABLE:-1}"
SSM_PARAM_NAME="${SSM_PARAM_NAME:-/spakira-lulu/dev}"

if [[ -z "$COMPONENT" ]]; then
  if [[ -f requirements.txt ]]; then COMPONENT=api
  elif [[ -f package.json ]]; then COMPONENT=front
  else die "Exportá COMPONENT=api|front"
  fi
fi

case "$COMPONENT" in
  api|backend)
    COMPONENT=api
    ECR_REPO="${ECR_REPO:-dev-spakira-api}"
    ECS_SERVICE="${ECS_SERVICE:-dev-spakira-api}"
    TASK_FAMILY="${TASK_FAMILY:-dev-spakira-api}"
    ;;
  front|frontend)
    COMPONENT=front
    ECR_REPO="${ECR_REPO:-dev-spakira-front}"
    ECS_SERVICE="${ECS_SERVICE:-dev-spakira-front}"
    TASK_FAMILY="${TASK_FAMILY:-dev-spakira-front}"
    VITE_API_URL="${VITE_API_URL:-https://spakira.e-mac.co/api}"
    ;;
  *)
    die "COMPONENT inválido: ${COMPONENT}"
    ;;
esac

ECS_CLUSTER="${ECS_CLUSTER:-dev-spakira-ecs}"
GIT_SHA="$(git -C "$REPO_DIR" rev-parse --short HEAD 2>/dev/null || echo local)"
IMAGE_TAG="${IMAGE_TAG:-$GIT_SHA}"

require_cmd docker
docker info >/dev/null 2>&1 || die "Docker daemon no responde."
[[ -f "${REPO_DIR}/${DOCKERFILE}" ]] || die "No hay ${DOCKERFILE} en ${REPO_DIR}"

current_ref() {
  if [[ -n "${CI_REF:-}" ]]; then
    echo "$CI_REF"
    return
  fi
  if [[ -n "${GITHUB_REF:-}" ]]; then
    echo "$GITHUB_REF"
    return
  fi
  git -C "$REPO_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo "detached"
}

is_main_ref() {
  local ref
  ref="$(current_ref)"
  [[ "$ref" == "main" || "$ref" == "refs/heads/main" ]]
}

resolve_ssm_blob() {
  if [[ -n "${AWSLOCAL_SSM_BLOB:-}" && -f "${AWSLOCAL_SSM_BLOB}" ]]; then
    echo "$AWSLOCAL_SSM_BLOB"
    return
  fi
  # Preferencia: override local → awslocal seed → copia en scripts/ci (Forgejo single-repo)
  local candidates=(
    "${WORKSPACE_ROOT}/awslocal/seed/ssm-blob.localhost.local.json"
    "${WORKSPACE_ROOT}/awslocal/seed/ssm-blob.localhost.json"
    "${WORKSPACE_ROOT}/awslocal/seed/ssm-blob.example.json"
    "${CI_SCRIPTS_ROOT}/seed/ssm-blob.localhost.json"
    "${REPO_DIR}/scripts/ci/seed/ssm-blob.localhost.json"
  )
  local f
  for f in "${candidates[@]}"; do
    if [[ -f "$f" ]]; then
      echo "$f"
      return
    fi
  done
  die "No hay seed SSM. Ver awslocal/seed/README.md"
}

require_localstack() {
  curl -sf "${LOCALSTACK_URL}/_localstack/health" >/dev/null 2>&1 \
    || die "LocalStack no responde en ${LOCALSTACK_URL}. Corré: ./awslocal/scripts/start.sh"
}

aws_local() {
  AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1 \
    aws --endpoint-url "$LOCALSTACK_URL" --region us-east-1 "$@"
}

publish_ssm_blob() {
  local blob
  blob="$(resolve_ssm_blob)"
  step "SSM put-parameter ${SSM_PARAM_NAME} ← $(basename "$blob")"
  require_cmd aws
  aws_local ssm put-parameter \
    --name "$SSM_PARAM_NAME" \
    --type String \
    --value "$(cat "$blob")" \
    --overwrite >/dev/null
  aws_local ssm get-parameter \
    --name "$SSM_PARAM_NAME" \
    --with-decryption \
    --query 'Parameter.Name' \
    --output text >/dev/null \
    || die "No pude leer ${SSM_PARAM_NAME} tras put-parameter"
  echo "${c_grn}OK${c_rst} Parameter Store local"
}

smoke_localstack() {
  # Bloqueante: no hay skip.
  step "Smoke LocalStack (${LOCALSTACK_URL})"
  require_localstack
  require_cmd aws
  aws_local s3 ls >/dev/null \
    || die "LocalStack S3 list falló (¿buckets seed? ./awslocal/scripts/start.sh)"
  aws_local s3api head-bucket --bucket dev-spakira-static-content >/dev/null \
    || die "Falta bucket static en LocalStack"
  aws_local s3api head-bucket --bucket dev-spakira-private-content >/dev/null \
    || die "Falta bucket private en LocalStack"
  aws_local ssm get-parameter \
    --name "$SSM_PARAM_NAME" \
    --with-decryption \
    --query 'Parameter.Name' \
    --output text >/dev/null \
    || die "SSM ${SSM_PARAM_NAME} no legible — publicá el seed (publish_ssm_blob)"
  echo "${c_grn}OK${c_rst} LocalStack S3/SSM smoke"
}

stub_ecs() {
  local image="$1"
  step "Stub ECS (LocalStack no emula Fargate; documentamos la revisión)"
  cat <<EOF
${c_dim}Would run on AWS (solo main/MODE=deploy):${c_rst}
  aws ecs describe-task-definition --task-definition ${TASK_FAMILY}
  # image → ${image}
  aws ecs register-task-definition …
  aws ecs update-service --cluster ${ECS_CLUSTER} --service ${ECS_SERVICE} …
EOF
}

push_local_registry() {
  local local_tag="${LOCAL_REGISTRY}/${ECR_REPO}:${IMAGE_TAG}"
  step "Push LocalStack-lab registry → ${local_tag}"
  if ! curl -sf "http://${LOCAL_REGISTRY}/v2/" >/dev/null 2>&1; then
    warn "Registry ${LOCAL_REGISTRY} no responde. Intentando awslocal registry…"
    if [[ -f "${WORKSPACE_ROOT}/awslocal/docker-compose.yml" ]]; then
      (cd "${WORKSPACE_ROOT}/awslocal" && docker compose up -d registry) || true
      sleep 2
    fi
  fi
  curl -sf "http://${LOCAL_REGISTRY}/v2/" >/dev/null \
    || die "Registry local ${LOCAL_REGISTRY} no disponible. ./awslocal/scripts/start-registry.sh"
  docker tag "${ECR_REPO}:${IMAGE_TAG}" "$local_tag"
  docker push "$local_tag" \
    || die "docker push a ${local_tag} falló (¿insecure-registries 127.0.0.1:5000?)"
  echo "${c_grn}OK${c_rst} ${local_tag}"
}

build_image() {
  local tag="$1"
  step "Build ${tag}"
  local args=(docker build --platform "$DOCKER_PLATFORM" -f "${REPO_DIR}/${DOCKERFILE}" -t "$tag")
  if [[ "$COMPONENT" == "front" ]]; then
    args+=(--build-arg "VITE_API_URL=${VITE_API_URL}")
  fi
  args+=("$REPO_DIR")
  "${args[@]}"
}

# Despliegue a lab LocalStack: bloqueante en ramas != main.
deploy_localstack() {
  step "Deploy → LocalStack lab (no AWS real)"
  require_localstack
  local local_img="${ECR_REPO}:${IMAGE_TAG}"
  build_image "$local_img"
  push_local_registry
  publish_ssm_blob
  smoke_localstack
  stub_ecs "${LOCAL_REGISTRY}/${ECR_REPO}:${IMAGE_TAG}"
  echo "${c_grn}LOCALSTACK DEPLOY OK${c_rst} image=${LOCAL_REGISTRY}/${ECR_REPO}:${IMAGE_TAG} ssm=${SSM_PARAM_NAME}"
}

assert_main_for_aws_deploy() {
  is_main_ref || die \
    "MODE=deploy (AWS real) solo desde main. Ref actual: $(current_ref).
     En feature/fix usá MODE=localstack (o MODE=auto)."
}

deploy_real() {
  assert_main_for_aws_deploy
  require_cmd aws
  require_cmd python3
  export AWS_PROFILE AWS_REGION

  local ecr_host="${SPAKIRA_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
  local image_sha="${ecr_host}/${ECR_REPO}:${IMAGE_TAG}"
  local image_latest="${ecr_host}/${ECR_REPO}:latest"

  if [[ "${SKIP_ASSUME_ROLE:-0}" != "1" ]]; then
    step "AssumeRole ${SPAKIRA_ACCOUNT_ID}"
    local creds
    creds="$(aws sts assume-role \
      --role-arn "$SPAKIRA_ROLE_ARN" \
      --role-session-name "ci-deploy-${COMPONENT}-${GIT_SHA}" \
      --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' \
      --output text)" || die "AssumeRole falló"
    export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
    AWS_ACCESS_KEY_ID="$(awk '{print $1}' <<<"$creds")"
    AWS_SECRET_ACCESS_KEY="$(awk '{print $2}' <<<"$creds")"
    AWS_SESSION_TOKEN="$(awk '{print $3}' <<<"$creds")"
    unset AWS_PROFILE
  fi

  step "Login ECR"
  aws ecr get-login-password --region "$AWS_REGION" \
    | docker login --username AWS --password-stdin "$ecr_host" >/dev/null

  build_image "$image_sha"
  docker tag "$image_sha" "$image_latest"
  step "Push ECR"
  docker push "$image_sha"
  docker push "$image_latest"

  if [[ "${SKIP_ROLLOUT:-0}" == "1" ]]; then
    warn "SKIP_ROLLOUT=1 — imagen publicada, sin update-service."
    echo "${c_grn}OK${c_rst} ${image_sha}"
    return 0
  fi

  step "Register task def + update-service"
  python3 - "$TASK_FAMILY" "$image_sha" "$AWS_REGION" "$ECS_CLUSTER" "$ECS_SERVICE" <<'PY'
import json, subprocess, sys
family, image, region, cluster, service = sys.argv[1:6]
raw = subprocess.check_output([
    "aws", "ecs", "describe-task-definition",
    "--region", region, "--task-definition", family,
    "--query", "taskDefinition",
], text=True)
td = json.loads(raw)
for k in ("taskDefinitionArn", "revision", "status", "requiresAttributes",
          "compatibilities", "registeredAt", "registeredBy", "deregisteredAt"):
    td.pop(k, None)
if not td.get("containerDefinitions"):
    raise SystemExit(f"task def {family} sin containers")
td["containerDefinitions"][0]["image"] = image
arn = subprocess.check_output([
    "aws", "ecs", "register-task-definition",
    "--region", region, "--cli-input-json", json.dumps(td),
    "--query", "taskDefinition.taskDefinitionArn", "--output", "text",
], text=True).strip()
subprocess.check_call([
    "aws", "ecs", "update-service",
    "--region", region, "--cluster", cluster, "--service", service,
    "--task-definition", arn, "--force-new-deployment",
], stdout=subprocess.DEVNULL)
print(f"  revisión: {arn.split('/')[-1]}")
PY

  if [[ "$WAIT_FOR_STABLE" == "1" ]]; then
    step "Esperando services-stable"
    aws ecs wait services-stable \
      --region "$AWS_REGION" --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE" \
      || die "Servicio no estabilizó"
  fi
  echo "${c_grn}Deploy OK${c_rst} ${image_sha}"
}

# ── Política de rama + resolución de MODE ───────────────────────────────────
REF_NOW="$(current_ref)"
REQUESTED_MODE="$MODE"

if [[ "$MODE" == "auto" ]]; then
  if is_main_ref; then
    MODE="dry-run"
  else
    MODE="localstack"
  fi
fi

# Alias: dry-run = localstack (mismo destino lab)
if [[ "$MODE" == "dry-run" ]]; then
  MODE="localstack"
fi

if [[ "$MODE" == "deploy" ]] && ! is_main_ref; then
  die "BLOQUEO: ref '${REF_NOW}' no es main → prohibido AWS real.
       Usá MODE=localstack (o MODE=auto). Deploy AWS solo desde main."
fi

if [[ "$MODE" == "localstack" ]] && ! is_main_ref; then
  : # ok — camino obligatorio en feature branches
fi

cat <<EOF

${c_dim}────────────────────────────────────────────${c_rst}
  MODE       : ${MODE} (pedido: ${REQUESTED_MODE})
  COMPONENT  : ${COMPONENT}
  REPO       : ${REPO_DIR}
  REF        : ${REF_NOW}
  TAG        : ${IMAGE_TAG}
  ECR_REPO   : ${ECR_REPO}
  SSM blob   : $(resolve_ssm_blob 2>/dev/null || echo "?")
${c_dim}────────────────────────────────────────────${c_rst}

EOF

case "$MODE" in
  localstack)
    deploy_localstack
    ;;
  deploy)
    deploy_real
    ;;
  *)
    die "MODE debe ser auto|localstack|dry-run|deploy (recibí: ${MODE})"
    ;;
esac
