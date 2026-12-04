#!/usr/bin/env bash
# find-polluter.sh - find the test file that pollutes shared state.
# Part of the systematic-debugging skill. Run from the project root:
#   bash <skill-dir>/scripts/find-polluter.sh --help
#
# Two modes:
#   --check PATH    Pollution = PATH exists after a test runs (stray file, dir, DB, .git ...).
#                   Runs each candidate alone; reports the first one that creates PATH.
#   --victim FILE   Pollution = FILE fails when run AFTER a candidate in the same process/run.
#                   Runs "candidate + victim" for each candidate; reports the first that breaks it.
#
# Options:
#   --files GLOB    Candidate test files (bash globstar pattern, e.g. 'test/**/*.test.ts'). Required.
#   --cmd TEMPLATE  Test command; '{}' is replaced by the file(s). Default: 'npm test -- {}'.
#                   Examples: 'npx vitest run --no-file-parallelism {}', 'npx jest --runInBand {}',
#                   'python -m pytest -p no:randomly {}', 'go test {}' (use package dirs as files).
#   --keep-going    Report every polluter instead of stopping at the first.
#
# Exit codes: 0 no polluter found, 1 polluter found, 2 usage error, 3 victim fails on its own.

set -u
shopt -s globstar nullglob

CHECK="" VICTIM="" FILES_GLOB="" CMD='npm test -- {}' KEEP_GOING=0

usage() { sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --check) CHECK="${2:-}"; shift 2 ;;
    --victim) VICTIM="${2:-}"; shift 2 ;;
    --files) FILES_GLOB="${2:-}"; shift 2 ;;
    --cmd) CMD="${2:-}"; shift 2 ;;
    --keep-going) KEEP_GOING=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [ -z "$FILES_GLOB" ] || { [ -z "$CHECK" ] && [ -z "$VICTIM" ]; } || { [ -n "$CHECK" ] && [ -n "$VICTIM" ]; }; then
  echo "need --files and exactly one of --check / --victim" >&2; usage >&2; exit 2
fi

run_cmd() { # $1 = space-separated file list
  local c="${CMD//\{\}/$1}"
  bash -c "$c" >/dev/null 2>&1
}

# Expand the glob (globstar: '**' also matches zero directories). Sort for a stable order.
mapfile -t FILES < <(for f in $FILES_GLOB; do printf '%s\n' "$f"; done | sort -u)
[ -n "$VICTIM" ] && mapfile -t FILES < <(printf '%s\n' "${FILES[@]}" | grep -vxF "$VICTIM")
TOTAL=${#FILES[@]}
echo "candidates: $TOTAL  command: $CMD"
[ "$TOTAL" -eq 0 ] && { echo "no files match: $FILES_GLOB" >&2; exit 2; }

FOUND=0

if [ -n "$CHECK" ]; then
  if [ -e "$CHECK" ]; then
    echo "'$CHECK' already exists before any test runs - remove it first (it is the evidence you are hunting)." >&2
    exit 2
  fi
  i=0
  for f in "${FILES[@]}"; do
    i=$((i + 1)); printf '[%d/%d] %s\n' "$i" "$TOTAL" "$f"
    run_cmd "$f"
    if [ -e "$CHECK" ]; then
      echo "POLLUTER: $f created $CHECK"; ls -la "$CHECK"; FOUND=1
      [ "$KEEP_GOING" -eq 1 ] || exit 1
      echo "  (remove '$CHECK' to continue cleanly)"; rm -rf -- "$CHECK"
    fi
  done
else
  if ! run_cmd "$VICTIM"; then
    echo "victim fails on its own - not a pollution problem; debug it directly." >&2; exit 3
  fi
  i=0
  for f in "${FILES[@]}"; do
    i=$((i + 1)); printf '[%d/%d] %s then %s\n' "$i" "$TOTAL" "$f" "$VICTIM"
    if ! run_cmd "$f $VICTIM"; then
      if run_cmd "$f"; then
        echo "POLLUTER: running $f before $VICTIM makes the victim fail"; FOUND=1
        [ "$KEEP_GOING" -eq 1 ] || exit 1
      else
        echo "  (skipped: $f fails on its own)"
      fi
    fi
  done
fi

[ "$FOUND" -eq 1 ] && exit 1
echo "no polluter found among $TOTAL candidates (try pairs in a different order, or the whole suite minus halves)"
exit 0
