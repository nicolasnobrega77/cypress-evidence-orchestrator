#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_ID="${RUN_ID:-run-$(date +%Y%m%dT%H%M%S%z)}"
EVIDENCE_ROOT="${EVIDENCE_ROOT:-${ROOT_DIR}/evidence/${RUN_ID}}"
SHARD_COUNT="${SHARD_COUNT:-2}"
BROWSER="${BROWSER:-firefox}"
BASE_URL="${BASE_URL:-http://127.0.0.1:4173}"
TARGET_A="${TARGET_A:-$(date -d '+5 seconds' --iso-8601=seconds)}"
TARGET_B="${TARGET_B:-$(date -d '+12 seconds' --iso-8601=seconds)}"
SPEC="cypress/e2e/timed-access-evidence.cy.js"

mkdir -p "${EVIDENCE_ROOT}/01-run/logs" "${EVIDENCE_ROOT}/01-run/workers"

log() {
  printf '%s %s\n' "$(date --iso-8601=ns)" "$*" | tee -a "${EVIDENCE_ROOT}/01-run/execution.log"
}

cleanup() {
  if [[ -n "${MOCK_PID:-}" ]]; then kill "${MOCK_PID}" 2>/dev/null || true; fi
}
trap cleanup EXIT

cd "${ROOT_DIR}"
node mock/server.mjs >"${EVIDENCE_ROOT}/01-run/mock.log" 2>&1 &
MOCK_PID=$!
for _attempt in $(seq 1 40); do
  if curl --silent --fail "${BASE_URL}/health" >/dev/null; then break; fi
  sleep 0.25
done
curl --silent --fail "${BASE_URL}/health" >"${EVIDENCE_ROOT}/01-run/health.json"

cat >"${EVIDENCE_ROOT}/01-run/manifest.json" <<EOF
{
  "runId": "${RUN_ID}",
  "baseUrl": "${BASE_URL}",
  "browser": "${BROWSER}",
  "shardCount": ${SHARD_COUNT},
  "targetA": "${TARGET_A}",
  "targetB": "${TARGET_B}",
  "classification": "SYNTHETIC_LOCAL_EVIDENCE"
}
EOF

if [[ ! -x "${ROOT_DIR}/node_modules/.bin/cypress" ]]; then
  log 'Cypress não encontrado. Execute npm install antes da coleta.'
  exit 1
fi

pids=()
labels=()
start_worker() {
  local wave="$1" target="$2" shard="$3"
  local label="wave-${wave}-shard-${shard}"
  local display_offset="${shard}"
  if [[ "${wave}" == "B" ]]; then display_offset=$((SHARD_COUNT + shard)); fi
  local xvfb_display=$((99 + display_offset))
  (
    XVFB_DISPLAY_NUM="${xvfb_display}" \
    EVIDENCE_ROOT="${EVIDENCE_ROOT}" WAVE="${wave}" SHARD_INDEX="${shard}" BASE_URL="${BASE_URL}" \
      "${ROOT_DIR}/node_modules/.bin/cypress" run \
      --headless --browser "${BROWSER}" --spec "${SPEC}" \
      --expose "WAVE=${wave},TARGET_AT=${target},SHARD_INDEX=${shard},SHARD_COUNT=${SHARD_COUNT},CAPTURE_TIMEOUT_MS=3000" \
      >"${EVIDENCE_ROOT}/01-run/logs/${label}.log" 2>&1
  ) &
  pids+=("$!")
  labels+=("${label}")
  log "Worker ${label} iniciado com display virtual :${xvfb_display}."
}

for shard in $(seq 0 $((SHARD_COUNT - 1))); do start_worker A "${TARGET_A}" "${shard}"; done
for shard in $(seq 0 $((SHARD_COUNT - 1))); do start_worker B "${TARGET_B}" "${shard}"; done

overall_exit=0
for index in "${!pids[@]}"; do
  if wait "${pids[$index]}"; then code=0; else code=$?; overall_exit=1; fi
  printf '%s\n' "${code}" >"${EVIDENCE_ROOT}/01-run/workers/${labels[$index]}-exit-code.txt"
  log "Worker ${labels[$index]} finalizado com código ${code}."
done

tar -czf "${EVIDENCE_ROOT}.tar.gz" -C "$(dirname "${EVIDENCE_ROOT}")" "$(basename "${EVIDENCE_ROOT}")"
log "Dossiê compactado em ${EVIDENCE_ROOT}.tar.gz"
exit "${overall_exit}"
