#!/usr/bin/env bash
# The single verdict for this repo (house law 2): report only. It never runs a formatter with --fix and
# never runs `npx cap sync`, which rewrites android/app/src/main/assets/public and would make the gate
# audit a tree it just changed.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1
ROOT="$PWD"
LOG_DIR="$(mktemp -d)"
trap 'rm -rf "$LOG_DIR"' EXIT

checks=0
failures=0
declare -a verdicts=()

record() {
  local name="$1" state="$2"
  checks=$((checks + 1))
  [ "$state" = "FAIL" ] && failures=$((failures + 1))
  verdicts+=("$(printf '%-4s %s' "$state" "$name")")
  printf '%-4s %s\n' "$state" "$name"
}

fail() { record "$1" "FAIL"; shift; for line in "$@"; do [ -n "$line" ] && printf '       %s\n' "$line"; done; }
pass() { record "$1" "PASS"; shift; for line in "$@"; do [ -n "$line" ] && printf '       %s\n' "$line"; done; }

# run_out <log-name> <command...> — prints the command's exit code, keeps its output in $LOG_DIR.
run_out() {
  local name="$1"; shift
  ( "$@" ) >"$LOG_DIR/$name.log" 2>&1
  echo $?
}

# The reporters colour their output, so every grep here runs against a de-ANSI'd copy (law 3).
plain() { sed -e 's/\x1b\[[0-9;]*m//g' "$1" 2>/dev/null; }

echo "kronium gate — $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
echo "root: $ROOT"
echo "node: $(node --version 2>/dev/null || echo MISSING) · npm: $(npm --version 2>/dev/null || echo MISSING)"
echo "git: $(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'not a checkout') @ $(git rev-parse --short HEAD 2>/dev/null || echo '?')"
echo

echo "— preconditions"
if ! command -v node >/dev/null 2>&1; then
  fail "node on PATH" "install Node 22.12+ (vitest engines) — nothing below can run"
  echo
  echo "SUMMARY: $checks checks, $failures failure(s)"
  exit 1
fi
pass "node on PATH" "$(node --version)"

if command -v npm >/dev/null 2>&1; then
  pass "npm on PATH" "$(npm --version)"
else
  fail "npm on PATH" "no npm, so the installed tree cannot be trusted or repaired"
fi

if [ -f package-lock.json ]; then
  pass "lockfile committed (law 18)"
else
  fail "lockfile committed (law 18)" "package-lock.json is absent, so installs are not reproducible"
fi

if [ -d node_modules/vitest ] && [ -d node_modules/vite ]; then
  pass "dev dependencies installed" "vitest $(node -p "require('./node_modules/vitest/package.json').version")"
else
  fail "dev dependencies installed" "node_modules is incomplete — run npm ci"
fi

if [ -f src/App.tsx ] && [ -f index.html ]; then
  pass "working tree is this repo"
else
  fail "working tree is this repo" "src/App.tsx or index.html is missing"
fi

tree_before="$(git status --porcelain 2>/dev/null)"

echo
echo "— type check"
code=$(run_out tsc npx --no-install tsc --noEmit)
if [ "$code" -eq 0 ]; then
  pass "tsc --noEmit"
else
  errors=$(plain "$LOG_DIR/tsc.log" | grep -cE 'error TS[0-9]+' || true)
  fail "tsc --noEmit" "$errors error line(s), exit $code"
  plain "$LOG_DIR/tsc.log" | sed -n '1,20p' | sed 's/^/       /'
fi

echo
echo "— unit tests"
if [ -d node_modules/vitest ]; then
  code=$(run_out vitest npx --no-install vitest run)
  summary="$(plain "$LOG_DIR/vitest.log" | grep -E 'Tests +[0-9]' | tail -1 | tr -s ' ')"
  files="$(plain "$LOG_DIR/vitest.log" | grep -E 'Test Files +[0-9]' | tail -1 | tr -s ' ')"
  if [ "$code" -eq 0 ]; then
    pass "vitest run" "${summary:-exit 0}" "${files:-}"
  else
    fail "vitest run" "exit $code" "${summary:-no summary line found}"
    plain "$LOG_DIR/vitest.log" | grep -E 'FAIL|AssertionError|×' | head -15 | sed 's/^/       /'
  fi
else
  fail "vitest run" "the vitest package is missing — a missing precondition is a FAIL, never a skip"
fi

echo
echo "— cloud laws (tools/cloud-laws.mjs)"
if [ -f tools/cloud-laws.mjs ]; then
  code=$(run_out laws node tools/cloud-laws.mjs)
  tally="$(plain "$LOG_DIR/laws.log" | grep -E '^PASS=[0-9]+ FAIL=[0-9]+' | tail -1)"
  if [ "$code" -eq 0 ]; then
    pass "cloud laws" "${tally:-exit 0}"
  else
    fail "cloud laws" "exit $code" "${tally:-no tally line found}"
    plain "$LOG_DIR/laws.log" | grep -E '^FAIL' | head -15 | sed 's/^/       /'
  fi
else
  fail "cloud laws" "tools/cloud-laws.mjs is missing — the K-A/K-B matrix is never skipped silently"
fi

echo
echo "— build"
if [ -d node_modules/vite ]; then
  code=$(run_out build npx --no-install vite build)
  if [ "$code" -eq 0 ]; then
    pass "vite build" "$(plain "$LOG_DIR/build.log" | grep -E 'built in' | tail -1 | tr -s ' ')"
    if [ -d dist ]; then
      echo "       bundle, raw vs gzip — no budget is pinned, compare by eye:"
      find dist/assets -type f \( -name '*.js' -o -name '*.css' \) 2>/dev/null | sort | while read -r f; do
        printf '       %10s B raw %10s B gzip  %s\n' "$(stat -c%s "$f")" "$(gzip -9 -c "$f" | wc -c)" "${f#dist/}"
      done
    else
      fail "dist/ emitted" "vite build exited 0 but dist/ is not on disk"
    fi
  else
    fail "vite build" "exit $code"
    tail -20 "$LOG_DIR/build.log" | sed 's/^/       /'
  fi
else
  fail "vite build" "node_modules/vite is missing — run npm ci"
fi

echo
echo "— gate purity"
tree_after="$(git status --porcelain 2>/dev/null)"
if [ "$tree_before" = "$tree_after" ]; then
  pass "gate wrote nothing" "git status identical before and after"
else
  fail "gate wrote nothing" "the tree changed while the gate ran:"
  diff <(echo "$tree_before") <(echo "$tree_after") | sed 's/^/       /'
fi

echo
echo "— profile minimums this repo does not have yet (law 2: stated, not silently skipped)"
echo "     GAP  no linter configured, so no lint check runs (eslint/oxlint would be a new dependency)"
echo "     GAP  no component/e2e environment (jsdom was declined in T009); rendered UI is checked in a browser"
echo "     GAP  no device-or-emulator smoke, so the Mobile profile minimum is still open (AGENTS.md §4)"
echo "     GAP  no bundle-size budget; the sizes above are printed for a human to compare"

echo
echo "SUMMARY: $checks checks, $failures failure(s)"
printf '  %s\n' "${verdicts[@]}"
[ "$failures" -eq 0 ] || exit 1
exit 0
