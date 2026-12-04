#!/usr/bin/env bash
# superskill installer
#   curl -fsSL https://raw.githubusercontent.com/yigitoo/superskill/main/install.sh | bash
#   ... | bash -s -- --project              # into ./.claude/skills (commit it with your repo)
#   ... | bash -s -- --agents               # also install the 4 role agents (frontend, backend, marketing, reviewer)
#   ... | bash -s -- --dir ~/.agents/skills # any skills directory (Codex, other agents)
#   ... | bash -s -- --ref v1.0.0           # a specific tag/branch
#   ... | bash -s -- --uninstall            # remove the skill (and agents installed by --agents)
set -euo pipefail

REPO="yigitoo/superskill"
NAME="superskill"
REF="main"
DEST="${HOME}/.claude/skills"
AGENTS_DEST="${HOME}/.claude/agents"
AGENTS=0
UNINSTALL=0

while [ $# -gt 0 ]; do
  case "$1" in
    --project) DEST="$(pwd)/.claude/skills"; AGENTS_DEST="$(pwd)/.claude/agents" ;;
    --dir) shift; [ $# -gt 0 ] || { echo "${NAME}: --dir needs a path" >&2; exit 1; }; DEST="${1/#\~/$HOME}" ;;
    --agents) AGENTS=1 ;;
    --agents-dir) shift; [ $# -gt 0 ] || { echo "${NAME}: --agents-dir needs a path" >&2; exit 1; }; AGENTS_DEST="${1/#\~/$HOME}"; AGENTS=1 ;;
    --ref) shift; [ $# -gt 0 ] || { echo "${NAME}: --ref needs a value" >&2; exit 1; }; REF="$1" ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help)
      cat <<'EOF'
superskill installer
  --project          install into ./.claude/skills (and ./.claude/agents with --agents)
  --dir <path>       install into any skills directory
  --agents           also install the role agents (superskill-frontend/backend/marketing/reviewer)
  --agents-dir <p>   where agents go (default ~/.claude/agents, or ./.claude/agents with --project)
  --ref <ref>        tag or branch to install (default main)
  --uninstall        remove what this installer added
EOF
      exit 0 ;;
    *) echo "${NAME}: unknown option $1 (try --help)" >&2; exit 1 ;;
  esac
  shift
done

TARGET="${DEST}/${NAME}"
AGENT_FILES="superskill-frontend.md superskill-backend.md superskill-marketing.md superskill-reviewer.md"

if [ "$UNINSTALL" = 1 ]; then
  if [ -d "$TARGET" ]; then rm -rf "$TARGET"; echo "${NAME}: removed $TARGET"; else echo "${NAME}: nothing at $TARGET"; fi
  for f in $AGENT_FILES; do
    if [ -f "${AGENTS_DEST}/$f" ]; then rm -f "${AGENTS_DEST}/$f"; echo "${NAME}: removed ${AGENTS_DEST}/$f"; fi
  done
  exit 0
fi

command -v tar >/dev/null || { echo "${NAME}: tar is required" >&2; exit 1; }
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

URL="https://codeload.github.com/${REPO}/tar.gz/${REF}"
echo "${NAME}: downloading ${REPO}@${REF}"
if command -v curl >/dev/null; then curl -fsSL "$URL" -o "$TMP/src.tgz"
elif command -v wget >/dev/null; then wget -qO "$TMP/src.tgz" "$URL"
else echo "${NAME}: curl or wget is required" >&2; exit 1; fi

tar -xzf "$TMP/src.tgz" -C "$TMP"
SRC="$(find "$TMP" -maxdepth 4 -type d -path "*/skills/${NAME}" | head -1)"
[ -n "$SRC" ] && [ -f "$SRC/SKILL.md" ] || { echo "${NAME}: SKILL.md not found in archive" >&2; exit 1; }
REPO_ROOT="$(cd "$SRC/../.." && pwd)"

mkdir -p "$DEST"
if [ -d "$TARGET" ]; then
  echo "${NAME}: updating existing install at $TARGET"
  rm -rf "$TARGET"
fi
cp -R "$SRC" "$TARGET"
chmod +x "$TARGET"/scripts/*.mjs "$TARGET"/playbooks/frontend/ui-taste/scripts/* 2>/dev/null || true
echo "${NAME}: installed skill to $TARGET"

if [ "$AGENTS" = 1 ]; then
  mkdir -p "$AGENTS_DEST"
  for f in $AGENT_FILES; do
    [ -f "$REPO_ROOT/agents/$f" ] || { echo "${NAME}: agent $f missing from archive" >&2; exit 1; }
    # Agents reference the skill through the plugin root; point them at this install instead.
    sed "s|\${CLAUDE_PLUGIN_ROOT}/skills/superskill|${TARGET}|g" "$REPO_ROOT/agents/$f" > "${AGENTS_DEST}/$f"
  done
  echo "${NAME}: installed agents to $AGENTS_DEST"
fi

if ! command -v node >/dev/null; then
  echo "${NAME}: note - Node.js 18+ is needed for the workspace scripts (the playbooks work without it)"
fi

echo
echo "  Try it:  \"use superskill: I want to build <your idea>\""
echo "  Setup:   node \"$TARGET/scripts/init.mjs\"          # in your project"
echo "  Stack:   node \"$TARGET/scripts/detect-stack.mjs\""
[ "$AGENTS" = 1 ] || echo "  Agents:  re-run with --agents to add the frontend/backend/marketing/reviewer subagents"
echo
