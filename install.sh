#!/usr/bin/env bash
# superskill installer - installs every skill of the pack (skills/*) side by side
#   curl -fsSL https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/install.sh | bash
#   ... | bash -s -- --agents             # also install the 4 role subagents into ~/.claude/agents
#   ... | bash -s -- --project            # into ./.claude/skills (+ ./.claude/agents with --agents)
#   ... | bash -s -- --dir ~/.agents/skills   # any skills directory (Codex, other agents)
#   ... | bash -s -- --ref v1.0.0         # a specific tag/branch
#   ... | bash -s -- --uninstall          # remove (add --project/--dir if you used them)
#   ./install.sh [flags]                  # from a local clone: installs the checked-out files
set -euo pipefail

REPO="yigitoo/claude-jarvis"
NAME="superskill"
REF="main"
DEST="${HOME}/.claude/skills"
AGENTS=0
UNINSTALL=0
FORCE_REMOTE=0

say() { echo "${NAME}: $*"; }
die() { echo "${NAME}: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --project) DEST="$(pwd)/.claude/skills" ;;
    --dir) shift; [ $# -gt 0 ] || die "--dir needs a path"; DEST="${1/#\~/$HOME}" ;;
    --ref) shift; [ $# -gt 0 ] || die "--ref needs a tag or branch"; REF="$1"; FORCE_REMOTE=1 ;;
    --agents) AGENTS=1 ;;
    --remote) FORCE_REMOTE=1 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help)
      cat <<'EOF'
superskill installer

  --project        install into ./.claude/skills (and ./.claude/agents) instead of ~/.claude
  --dir <path>     install into any skills directory (agents go to <path>/../agents)
  --agents         also copy the role subagents (agents/superskill-*.md)
  --ref <ref>      download a specific tag or branch (default: main)
  --remote         download from GitHub even when run from a local clone
  --uninstall      remove every pack skill (and superskill-*.md agents) from the chosen scope
EOF
      exit 0 ;;
    *) die "unknown option $1 (try --help)" ;;
  esac
  shift
done

TARGET="${DEST}/${NAME}"
AGENTS_DEST="$(dirname "$DEST")/agents"
MARKER=".superskill-pack"   # written into every installed skill folder; uninstall removes only marked folders

if [ "$UNINSTALL" = 1 ]; then
  gone=0
  for d in "$DEST"/*/; do
    [ -f "$d$MARKER" ] || continue
    rm -rf "$d"; gone=$((gone + 1))
  done
  say "removed $gone skill(s) from $DEST"
  removed=0
  for f in "$AGENTS_DEST"/superskill-*.md; do
    [ -e "$f" ] || continue
    rm -f "$f"; removed=$((removed + 1))
  done
  [ "$removed" -gt 0 ] && say "removed $removed agent(s) from $AGENTS_DEST"
  exit 0
fi

# Source: the local clone this script lives in, or a GitHub tarball (curl | bash).
SRC_ROOT=""
SELF="${BASH_SOURCE[0]:-}"
if [ "$FORCE_REMOTE" = 0 ] && [ -n "$SELF" ] && [ -f "$SELF" ]; then
  here="$(cd "$(dirname "$SELF")" && pwd)"
  [ -f "$here/skills/${NAME}/SKILL.md" ] && SRC_ROOT="$here"
fi

TMP=""
cleanup() { [ -n "$TMP" ] && rm -rf "$TMP"; return 0; }
trap cleanup EXIT

if [ -n "$SRC_ROOT" ]; then
  say "installing from local clone $SRC_ROOT"
else
  command -v tar >/dev/null || die "tar is required"
  TMP="$(mktemp -d)"
  URL="https://codeload.github.com/${REPO}/tar.gz/${REF}"
  say "downloading ${REPO}@${REF}"
  if command -v curl >/dev/null; then curl -fsSL "$URL" -o "$TMP/src.tgz"
  elif command -v wget >/dev/null; then wget -qO "$TMP/src.tgz" "$URL"
  else die "curl or wget is required"; fi
  tar -xzf "$TMP/src.tgz" -C "$TMP"
  SKILL_DIR="$(find "$TMP" -maxdepth 4 -type d -path "*/skills/${NAME}" | head -1)"
  [ -n "$SKILL_DIR" ] || die "skills/${NAME} not found in archive"
  SRC_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"
fi

[ -f "$SRC_ROOT/skills/${NAME}/SKILL.md" ] || die "skills/${NAME}/SKILL.md not found in $SRC_ROOT"

mkdir -p "$DEST"
count=0
for src in "$SRC_ROOT"/skills/*/; do
  [ -f "${src}SKILL.md" ] || continue
  skill="$(basename "$src")"
  dest="$DEST/$skill"
  if [ -d "$dest" ] && [ ! -f "$dest/$MARKER" ]; then
    say "skipping $skill: $dest exists and was not installed by superskill (remove it to replace)"
    continue
  fi
  rm -rf "$dest"
  cp -R "$src" "$dest"
  : > "$dest/$MARKER"
  find "$dest" -type f \( -name '*.mjs' -o -name '*.sh' \) -exec chmod +x {} + 2>/dev/null || true
  count=$((count + 1))
done
say "installed $count skill(s) to $DEST"

if [ "$AGENTS" = 1 ]; then
  if ls "$SRC_ROOT"/agents/*.md >/dev/null 2>&1; then
    mkdir -p "$AGENTS_DEST"
    count=0
    for f in "$SRC_ROOT"/agents/*.md; do
      cp "$f" "$AGENTS_DEST/"; count=$((count + 1))
    done
    say "installed $count agent(s) to $AGENTS_DEST"
  else
    say "no agents/*.md found in source - skipped --agents"
  fi
fi

echo
echo "  Try it:   \"Using superskill, I have an idea: ...\""
echo "  Init:     node \"$TARGET/scripts/init.mjs\"          # docs/superskill workspace in your project"
echo "  Board:    node \"$TARGET/scripts/board.mjs\"         # work-order kanban"
[ "$AGENTS" = 1 ] || echo "  Agents:   re-run with --agents to add the frontend/backend/marketing/reviewer subagents"
echo "  Hooks:    the SessionStart reminder ships with the plugin: /plugin marketplace add ${REPO}"
echo
