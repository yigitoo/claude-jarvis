#!/bin/sh
# Jarvis installer for macOS and Linux.
#
#   curl -fsSL https://jarvis.yigito.com/install.sh | sh
#   curl -fsSL https://jarvis.yigito.com/install.sh | sh -s -- --yes --no-onboard
#
# What it does, in order:
#   1. installs what is missing: Node.js 20+ (a private copy in ~/.jarvis/node, from
#      nodejs.org, checksum verified), git, and the Claude Code CLI
#   2. clones or updates Jarvis into ~/.jarvis/app (git, at a ref you choose); run from a
#      clone (./setup.sh), it builds that clone in place instead, uncommitted work included
#   3b. on macOS, builds and installs the Jarvis desktop app (needs Rust; installed if missing)
#   3. installs dependencies and builds the daemon and the phone app
#   4. writes a `jarvis` launcher into ~/.local/bin and puts that on your PATH
#   5. runs `jarvis setup`, which installs Tailscale and the rest and configures it
#
# It never runs sudo: a missing system package (git on Linux) is installed when run as root,
# otherwise it prints the command to run. Re-running it upgrades in place. Remove with --uninstall.
#
# Options (or environment variables):
#   -y, --yes        take defaults, ask nothing          JARVIS_YES=1
#   --no-install-deps  report missing tools instead of installing them
#   --no-onboard     stop after installing; skip `jarvis setup`
#   --ref <ref>      branch, tag or commit to install     JARVIS_REF   (default: main)
#   --dir <path>     where the code goes                  JARVIS_DIR   (default: ~/.jarvis/app)
#   --uninstall      remove the code and the launcher (asks before touching your config)
#                    JARVIS_REPO overrides the git URL; JARVIS_BIN_DIR the launcher dir.
#
# The whole script is wrapped in main(), called on the last line, so a
# partial download runs nothing.

set -eu

main() {
  # Run from a clone (./site/install.sh or ./setup.sh): install what is committed there, not
  # GitHub's main, so unpushed work is what you get. JARVIS_REPO / JARVIS_REF still win.
  LOCAL_CLONE=""
  if [ -f "$0" ]; then
    here="$(cd "$(dirname "$0")" && pwd)"
    for cand in "$here" "$(dirname "$here")"; do
      if [ -f "$cand/apps/jarvis-daemon/package.json" ] && git -C "$cand" rev-parse -q --verify HEAD >/dev/null 2>&1; then
        LOCAL_CLONE="$cand"
        break
      fi
    done
  fi
  # Set when JARVIS_DIR / --dir names a place: then a clone is copied there, not used in place.
  DIR_SET=0
  if [ -n "${JARVIS_DIR:-}" ]; then DIR_SET=1; fi
  if [ -n "$LOCAL_CLONE" ]; then
    JARVIS_REPO="${JARVIS_REPO:-file://$LOCAL_CLONE}"
    JARVIS_REF="${JARVIS_REF:-$(git -C "$LOCAL_CLONE" rev-parse --abbrev-ref HEAD)}"
  fi
  DESKTOP="${JARVIS_DESKTOP:-1}"
  JARVIS_REPO="${JARVIS_REPO:-https://github.com/yigitoo/claude-jarvis.git}"
  JARVIS_REF="${JARVIS_REF:-main}"
  JARVIS_DIR="${JARVIS_DIR:-$HOME/.jarvis/app}"
  JARVIS_BIN_DIR="${JARVIS_BIN_DIR:-$HOME/.local/bin}"
  JARVIS_CONFIG_DIR="${JARVIS_HOME:-$HOME/.jarvis}"
  YES="${JARVIS_YES:-0}"
  INSTALL_DEPS=1
  ONBOARD=1
  UNINSTALL=0
  LOG=""
  REPORTED=0
  T_START="$(now)"
  retry_cmd "$@"

  while [ $# -gt 0 ]; do
    case "$1" in
      -y|--yes) YES=1 ;;
      --install-deps) INSTALL_DEPS=1 ;;
      --no-install-deps) INSTALL_DEPS=0 ;;
      --no-onboard) ONBOARD=0 ;;
      --uninstall) UNINSTALL=1 ;;
      --ref) [ $# -ge 2 ] || die "--ref needs a branch, tag or commit"; JARVIS_REF="$2"; shift ;;
      --ref=*) JARVIS_REF="${1#--ref=}" ;;
      --dir) [ $# -ge 2 ] || die "--dir needs a path"; JARVIS_DIR="$2"; DIR_SET=1; shift ;;
      --dir=*) JARVIS_DIR="${1#--dir=}"; DIR_SET=1 ;;
      --no-desktop) DESKTOP=0 ;;
      -h|--help) usage; return 0 ;;
      *) die "unknown option: $1 (try --help)" ;;
    esac
    shift
  done
  case "$YES" in 1|true|yes) YES=1 ;; *) YES=0 ;; esac
  # From a clone with no --dir: that clone is the install (one copy, your edits included).
  IN_PLACE=0
  if [ -n "$LOCAL_CLONE" ] && [ "$DIR_SET" = 0 ]; then
    IN_PLACE=1
    JARVIS_DIR="$LOCAL_CLONE"
  fi
  case "$JARVIS_DIR" in "~"/*) JARVIS_DIR="$HOME/${JARVIS_DIR#"~/"}" ;; esac
  case "$JARVIS_DIR" in /*) ;; *) JARVIS_DIR="$(pwd)/$JARVIS_DIR" ;; esac

  setup_style
  setup_tty

  if [ "$(id -u)" = 0 ] && [ "${JARVIS_ALLOW_ROOT:-0}" != 1 ]; then
    die "Do not run this as root. Jarvis runs as your own user. (Set JARVIS_ALLOW_ROOT=1 to override, e.g. in a throwaway container.)"
  fi

  detect_platform

  if [ "$UNINSTALL" = 1 ]; then
    uninstall
    return 0
  fi

  trap on_exit EXIT
  header
  section "Checking your system"
  check_prereqs
  section "Installing Jarvis"
  fetch_code
  install_deps
  build
  write_shim
  path_hint
  install_desktop
  success_panel

  if [ "$ONBOARD" = 0 ]; then
    return 0
  fi
  setup_args=""
  # Older checkouts (an older --ref) don't know the flag: setup would stop at "Unknown option".
  if [ "$INSTALL_DEPS" = 1 ] && grep -rqs -- "install-deps" "$JARVIS_DIR/apps/jarvis-daemon/dist"; then setup_args="--install-deps"; fi
  export JARVIS_LAUNCHER="$SHIM"
  trap - EXIT
  if [ "$YES" = 1 ] || [ "$INTERACTIVE" = 0 ]; then
    # shellcheck disable=SC2086 # setup_args is empty or one fixed flag
    exec "$SHIM" setup --yes $setup_args
  fi
  # shellcheck disable=SC2086
  exec "$SHIM" setup $setup_args </dev/tty
}

usage() {
  cat <<'USAGE'
Jarvis installer for macOS and Linux

  curl -fsSL https://jarvis.yigito.com/install.sh | sh -s -- [options]

  -y, --yes        take defaults, ask nothing (JARVIS_YES=1)
  --no-desktop     skip building the macOS desktop app
  --no-install-deps  do not install missing tools (Node.js, git, Claude Code, Tailscale);
                   by default the installer installs them itself
  --no-onboard     install only; skip `jarvis setup`
  --ref <ref>      branch, tag or commit (JARVIS_REF, default: main)
  --dir <path>     install location (JARVIS_DIR, default: ~/.jarvis/app)
  --uninstall      remove the code and launcher; asks before removing ~/.jarvis

  JARVIS_REPO      git URL or local path to install from
  JARVIS_BIN_DIR   where the jarvis launcher goes (default: ~/.local/bin)
USAGE
}

# ---------- output ----------

# Colors only on a terminal, never with NO_COLOR or TERM=dumb. Spinners only on a
# terminal (not in CI); everywhere else each step prints plain lines.
setup_style() {
  ESC="$(printf '\033')"
  BOLD="" DIM="" RED="" GREEN="" YELLOW="" CYAN="" RESET=""
  if [ -t 1 ] && [ -z "${NO_COLOR+x}" ] && [ "${TERM:-}" != dumb ]; then
    BOLD="${ESC}[1m" DIM="${ESC}[2m" RED="${ESC}[31m" GREEN="${ESC}[32m" YELLOW="${ESC}[33m" CYAN="${ESC}[36m" RESET="${ESC}[0m"
  fi
  SPIN=0
  if [ -t 1 ] && [ "${TERM:-dumb}" != dumb ] && [ -z "${CI:-}" ]; then SPIN=1; fi
  CLR="${ESC}[2K"
  SPIN_DELAY=1
  if [ "$SPIN" = 1 ] && sleep 0.1 2>/dev/null; then SPIN_DELAY=0.1; fi
  case "${LC_ALL:-${LC_CTYPE:-${LANG:-}}}" in
    *UTF-8*|*utf-8*|*UTF8*|*utf8*) UNI=1 M_OK="✓" M_WARN="!" M_FAIL="✗" M_DOT="·" B_TL="╭" B_TR="╮" B_BL="╰" B_BR="╯" B_H="─" B_V="│" ;;
    *) UNI=0 M_OK="ok" M_WARN="!!" M_FAIL="xx" M_DOT="-" B_TL="+" B_TR="+" B_BL="+" B_BR="+" B_H="-" B_V="|" ;;
  esac
}

say() { printf '%s\n' "$*"; }
ok() { printf '  %s%s%s %s\n' "$GREEN" "$M_OK" "$RESET" "$*"; }
warn() { printf '  %s%s%s %s\n' "$YELLOW" "$M_WARN" "$RESET" "$*"; }
fail() { printf '  %s%s%s %s\n' "$RED" "$M_FAIL" "$RESET" "$*" >&2; }
note() { printf '    %s%s%s\n' "$DIM" "$*" "$RESET"; }
step() { printf '  %s%s%s %s\n' "$DIM" "$M_DOT" "$RESET" "$*"; }
die() { fail "$*"; REPORTED=1; exit 1; }
section() { printf '\n%s%s%s\n' "$BOLD" "$*" "$RESET"; }
dim() { printf '%s%s%s' "$DIM" "$*" "$RESET"; }

header() {
  say "${BOLD}Jarvis installer${RESET} $(dim "$M_DOT $OS_LABEL $ARCH")"
  if [ "$IN_PLACE" = 1 ]; then
    say "Builds Jarvis from this checkout ($(tilde "$JARVIS_DIR")), your uncommitted changes included."
  elif [ -d "$JARVIS_DIR/.git" ]; then
    say "Updates Jarvis in $(tilde "$JARVIS_DIR") to $JARVIS_REF. Usually under a minute."
  else
    say "Installs Jarvis into $(tilde "$JARVIS_DIR") and the jarvis command into $(tilde "$JARVIS_BIN_DIR")."
    say "$(dim "Takes about 1-3 minutes the first time, most of it npm install.")"
  fi
  say "$(dim "Missing tools (Node.js, git, Claude Code) are installed for you.")"
}

# 0:12 style elapsed time: 7s, 1m 05s.
fmt_secs() {
  if [ "$1" -lt 60 ]; then printf '%ss' "$1"; else printf '%sm %02ds' "$(($1 / 60))" "$(($1 % 60))"; fi
}

# The command that runs this installer again with the same options (shown on failure).
retry_cmd() {
  RETRY_CMD="curl -fsSL https://jarvis.yigito.com/install.sh | sh"
  if [ $# -gt 0 ]; then
    RETRY_CMD="$RETRY_CMD -s --"
    for a in "$@"; do
      case "$a" in
        *[!A-Za-z0-9._/=:@+-]*|"") RETRY_CMD="$RETRY_CMD $(sq "$a")" ;;
        *) RETRY_CMD="$RETRY_CMD $a" ;;
      esac
    done
  fi
}

retry_hint() {
  {
    printf '\n'
    if [ -n "$LOG" ] && [ -f "$LOG" ]; then printf '  %-10s %s\n' "Full log" "$(tilde "$LOG")"; fi
    printf '  %-10s %s\n' "Retry" "$RETRY_CMD"
  } >&2
}

# Any exit that was not already explained (set -e, Ctrl-C) still gets the log and retry lines.
on_exit() {
  rc=$?
  if [ "$rc" = 0 ] || [ "$REPORTED" = 1 ]; then return; fi
  if [ "$SPIN" = 1 ]; then printf '\r%s' "$CLR"; fi
  if [ "$rc" = 130 ]; then fail "Stopped. Nothing was removed; run it again to continue."; else fail "The install stopped unexpectedly (exit $rc)."; fi
  retry_hint
}

# One spinner frame for counter $1.
frame() {
  if [ "$UNI" = 1 ]; then
    case $(($1 % 10)) in 0) printf '⠋' ;; 1) printf '⠙' ;; 2) printf '⠹' ;; 3) printf '⠸' ;; 4) printf '⠼' ;; 5) printf '⠴' ;; 6) printf '⠦' ;; 7) printf '⠧' ;; 8) printf '⠇' ;; *) printf '⠏' ;; esac
  else
    case $(($1 % 4)) in 0) printf '|' ;; 1) printf '/' ;; 2) printf '%s' '-' ;; *) printf '\\' ;; esac
  fi
}

# spin_wait pid label t0: animates until pid exits, then returns its exit status.
spin_wait() {
  _i=0
  while kill -0 "$1" 2>/dev/null; do
    _i=$((_i + 1))
    printf '\r%s  %s%s%s %s %s%s%s' "$CLR" "$CYAN" "$(frame "$_i")" "$RESET" "$2" "$DIM" "$(fmt_secs $(($(now) - $3)))" "$RESET"
    sleep "$SPIN_DELAY"
  done
  printf '\r%s' "$CLR"
  _rc=0
  wait "$1" || _rc=$?
  return "$_rc"
}

# Display width of a string (colors stripped).
vlen() { printf '%s' "$1" | sed "s/${ESC}\[[0-9;]*m//g" | wc -m | tr -d ' '; }
repeat() {
  _r="" _n="$2"
  while [ "$_n" -gt 0 ]; do _r="$_r$1"; _n=$((_n - 1)); done
  printf '%s' "$_r"
}

# box line...: a framed panel (ASCII without a UTF-8 locale).
box() {
  _w=0
  for _l in "$@"; do
    _n="$(vlen "$_l")"
    if [ "$_n" -gt "$_w" ]; then _w="$_n"; fi
  done
  printf '  %s%s%s%s%s\n' "$DIM" "$B_TL" "$(repeat "$B_H" $((_w + 2)))" "$B_TR" "$RESET"
  for _l in "$@"; do
    _n="$(vlen "$_l")"
    printf '  %s%s%s %s%s %s%s%s\n' "$DIM" "$B_V" "$RESET" "$_l" "$(repeat ' ' $((_w - _n)))" "$DIM" "$B_V" "$RESET"
  done
  printf '  %s%s%s%s%s\n' "$DIM" "$B_BL" "$(repeat "$B_H" $((_w + 2)))" "$B_BR" "$RESET"
}

success_panel() {
  took="$(fmt_secs $(($(now) - T_START)))"
  if [ "$ONBOARD" = 1 ]; then
    next="jarvis setup starts now and asks a few questions."
  elif [ "$SHIM_ON_PATH" = 1 ]; then
    next="Run ${BOLD}jarvis setup${RESET} to configure it."
  else
    next="Run ${BOLD}$(tilde "$SHIM") setup${RESET} to configure it."
  fi
  say ""
  box "${GREEN}${M_OK}${RESET} ${BOLD}Jarvis is installed${RESET}  $(dim "v$VERSION $M_DOT $JARVIS_REF @ $REV $M_DOT $took")" \
    "" \
    "$(dim "Code    ") $(tilde "$JARVIS_DIR")" \
    "$(dim "Command ") $(tilde "$SHIM")" \
    "$(dim "Config  ") $(tilde "$JARVIS_CONFIG_DIR")" \
    "$(dim "Log     ") $(tilde "$LOG")" \
    ${DESKTOP_APP:+"$(dim "App     ") $(tilde "$DESKTOP_APP")"} \
    "" \
    "$next"
  say ""
}

# Questions are read from /dev/tty so they work under `curl | sh`.
setup_tty() {
  INTERACTIVE=0
  if [ "$YES" = 0 ] && [ -t 1 ] && (: </dev/tty) 2>/dev/null; then INTERACTIVE=1; fi
}

# ask_yn "Question" default(y|n) -> returns 0 for yes
ask_yn() {
  if [ "$INTERACTIVE" = 0 ]; then
    [ "$2" = y ]
    return
  fi
  if [ "$2" = y ]; then hint="[Y/n]"; else hint="[y/N]"; fi
  while :; do
    printf '  %s?%s %s %s%s%s ' "$CYAN" "$RESET" "$1" "$DIM" "$hint" "$RESET" >/dev/tty
    IFS= read -r answer </dev/tty || answer=""
    case "$answer" in
      "") [ "$2" = y ]; return ;;
      y|Y|yes|YES|e|E|evet) return 0 ;;
      n|N|no|NO|h|H|hayir) return 1 ;;
      *) printf '    Answer y or n.\n' >/dev/tty ;;
    esac
  done
}

# Display only: shows $HOME as a literal "~".
# shellcheck disable=SC2088
tilde() {
  case "$1" in "$HOME") printf '~' ;; "$HOME"/*) printf '~/%s' "${1#"$HOME"/}" ;; *) printf '%s' "$1" ;; esac
}

now() { date +%s; }

# run_try "doing" cmd...: the same spinner, but a failure only returns non-zero (the log keeps the output).
run_try() {
  label="$1"
  shift
  t0="$(now)"
  if [ "$SPIN" = 1 ]; then
    "$@" >>"$LOG" 2>&1 &
    pid=$!
    trap 'kill "$pid" 2>/dev/null; exit 130' INT TERM
    if spin_wait "$pid" "$label" "$t0"; then rc=0; else rc=$?; fi
    trap - INT TERM
  else
    step "$label..."
    if "$@" >>"$LOG" 2>&1; then rc=0; else rc=$?; fi
  fi
  return "$rc"
}

# run_logged "doing" "done" cmd... (empty "done": silent on success): a spinner (or one plain line) while it runs, one line
# on success, and on failure the log tail, the log path and the command to retry.
run_logged() {
  label="$1"
  done_label="$2"
  shift 2
  t0="$(now)"
  if [ "$SPIN" = 1 ]; then
    "$@" >>"$LOG" 2>&1 &
    pid=$!
    trap 'kill "$pid" 2>/dev/null; exit 130' INT TERM
    if spin_wait "$pid" "$label" "$t0"; then rc=0; else rc=$?; fi
    trap - INT TERM
  else
    step "$label..."
    if "$@" >>"$LOG" 2>&1; then rc=0; else rc=$?; fi
  fi
  if [ "$rc" = 0 ]; then
    if [ -n "$done_label" ]; then ok "$done_label $(dim "$(fmt_secs $(($(now) - t0)))")"; fi
    return 0
  fi
  fail "$label failed after $(fmt_secs $(($(now) - t0))) (exit $rc). Last lines of the log:"
  tail -n 20 "$LOG" | sed 's/^/      /' >&2
  REPORTED=1
  retry_hint
  exit 1
}

# ---------- platform and prerequisites ----------

detect_platform() {
  ARCH="$(uname -m)"
  case "$(uname -s)" in
    Darwin) OS=macos OS_LABEL=macOS ;;
    Linux)
      OS=linux OS_LABEL=Linux
      if grep -qi microsoft /proc/version 2>/dev/null; then OS_LABEL="Linux (WSL)"; fi
      ;;
    MINGW*|MSYS*|CYGWIN*) die "This is the macOS/Linux installer. On Windows use WSL 2 (recommended) or: irm https://jarvis.yigito.com/install.ps1 | iex" ;;
    *) die "Unsupported system: $(uname -s). Jarvis supports macOS and Linux (Windows via WSL 2)." ;;
  esac
  PM=""
  if [ "$OS" = macos ]; then
    if command -v brew >/dev/null 2>&1; then PM=brew; fi
  else
    for p in apt-get dnf pacman zypper apk brew; do
      if command -v "$p" >/dev/null 2>&1; then PM="$p"; break; fi
    done
  fi
}

# The install command for a package on this system (printed, or offered when it needs no sudo).
fix_for() {
  case "$1:$PM" in
    node:brew) echo "brew install node" ;;
    node:apt-get) echo "sudo apt-get install -y nodejs npm   # if that is older than 20: https://nodejs.org/en/download" ;;
    node:dnf) echo "sudo dnf install -y nodejs npm" ;;
    node:pacman) echo "sudo pacman -S nodejs npm" ;;
    node:zypper) echo "sudo zypper install nodejs20" ;;
    node:apk) echo "sudo apk add nodejs npm" ;;
    node:*) echo "install Node.js 20 or newer from https://nodejs.org/en/download" ;;
    git:brew) echo "brew install git" ;;
    git:apt-get) echo "sudo apt-get install -y git" ;;
    git:dnf) echo "sudo dnf install -y git" ;;
    git:pacman) echo "sudo pacman -S git" ;;
    git:zypper) echo "sudo zypper install git" ;;
    git:apk) echo "sudo apk add git" ;;
    git:*) if [ "$OS" = macos ]; then echo "xcode-select --install"; else echo "install git with your package manager"; fi ;;
    tailscale:brew) echo "brew install --cask tailscale" ;;
    tailscale:*) if [ "$OS" = macos ]; then echo "install from https://tailscale.com/download/mac"; else echo "curl -fsSL https://tailscale.com/install.sh | sh"; fi ;;
    whisper:brew) echo "brew install whisper-cpp" ;;
    whisper:*) echo "build whisper.cpp (https://github.com/ggml-org/whisper.cpp) and put whisper-server on PATH" ;;
    claude:*) echo "curl -fsSL https://claude.ai/install.sh | bash   # then run: claude" ;;
  esac
}

# ---------- automatic installs ----------
# Missing tools are installed, not printed. Node.js goes into ~/.jarvis/node from nodejs.org
# (checksum verified, no sudo, nothing system-wide). git comes from Homebrew or the Xcode
# Command Line Tools on macOS, and from the package manager on Linux (the one step that may
# ask for your password). --no-install-deps turns all of this off.

NODE_MAJOR=22

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'
  else return 1; fi
}

fetch_to() { # url file
  if command -v curl >/dev/null 2>&1; then curl -fsSL --retry 3 -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then wget -q -O "$2" "$1"
  else return 1; fi
}

# Downloads the latest Node.js $NODE_MAJOR for this machine into ~/.jarvis/node.
install_private_node() {
  case "$OS-$ARCH" in
    macos-arm64) plat=darwin-arm64 ;;
    macos-x86_64) plat=darwin-x64 ;;
    linux-x86_64|linux-amd64) plat=linux-x64 ;;
    linux-aarch64|linux-arm64) plat=linux-arm64 ;;
    *) return 1 ;;
  esac
  # Official builds need glibc; Alpine (musl) uses its own package instead.
  if [ "$OS" = linux ] && ldd --version 2>&1 | grep -qi musl; then return 1; fi
  base="https://nodejs.org/dist/latest-v$NODE_MAJOR.x"
  work="$(mktemp -d)"
  fetch_to "$base/SHASUMS256.txt" "$work/sums" || { rm -rf "$work"; return 1; }
  line="$(grep " node-v[0-9.]*-$plat\.tar\.gz\$" "$work/sums" | head -n 1)"
  [ -n "$line" ] || { rm -rf "$work"; return 1; }
  want="${line%% *}"
  file="${line##* }"
  fetch_to "$base/$file" "$work/node.tgz" || { rm -rf "$work"; return 1; }
  got="$(sha256_of "$work/node.tgz")" || { rm -rf "$work"; return 1; }
  if [ "$got" != "$want" ]; then rm -rf "$work"; echo "checksum mismatch for $file" >&2; return 1; fi
  mkdir -p "$work/x"
  tar -xzf "$work/node.tgz" -C "$work/x" --strip-components 1 || { rm -rf "$work"; return 1; }
  rm -rf "$NODE_HOME.new"
  mv "$work/x" "$NODE_HOME.new"
  rm -rf "$NODE_HOME"
  mv "$NODE_HOME.new" "$NODE_HOME"
  rm -rf "$work"
}

# Runs a system package install with Homebrew, or as root. Otherwise it fails and the caller
# prints the command to run (this script never runs sudo itself).
pm_install() { # package
  case "$PM" in
    brew) set -- brew install "$1" ;;
    apt-get) set -- apt-get install -y "$1" ;;
    dnf) set -- dnf install -y "$1" ;;
    pacman) set -- pacman -S --noconfirm --needed "$1" ;;
    zypper) set -- zypper --non-interactive install "$1" ;;
    apk) set -- apk add "$1" ;;
    *) return 1 ;;
  esac
  if [ "$1" = brew ] || [ "$(id -u)" = 0 ]; then "$@"; return; fi
  return 1
}

git_ok() { command -v git >/dev/null 2>&1 && git --version >/dev/null 2>&1; }

# macOS without Homebrew: the Command Line Tools installer, then wait until git works.
install_clt_git() {
  xcode-select --install >/dev/null 2>&1 || true
  note "macOS opened the Command Line Tools installer. Click Install; this continues by itself."
  waited=0
  while ! git_ok; do
    [ "$waited" -lt 1800 ] || return 1
    sleep 5
    waited=$((waited + 5))
  done
}

ensure_node() {
  if node_ok && command -v npm >/dev/null 2>&1; then
    ok "Node.js $(node -p process.versions.node) $(dim "$(command -v node)")"
    return
  fi
  if command -v node >/dev/null 2>&1 && ! node_ok; then
    warn "Node.js $(node -p process.versions.node 2>/dev/null) is older than 20; installing a private copy for Jarvis"
  else
    warn "Node.js not found; installing it"
  fi
  [ "$INSTALL_DEPS" = 1 ] || die "Install Node.js 20 or newer (https://nodejs.org/en/download), or run without --no-install-deps."
  if [ -z "$LOG" ]; then LOG="$(mktemp)"; fi
  if run_try "Downloading Node.js $NODE_MAJOR from nodejs.org" install_private_node; then
    PATH="$NODE_HOME/bin:$PATH"; export PATH
  elif [ -n "$PM" ]; then
    warn "No prebuilt Node.js for this system; using $PM"
    pm_install "$( [ "$PM" = brew ] && echo node || echo nodejs)" >>"$LOG" 2>&1 || true
    hash -r 2>/dev/null || true
    if ! command -v npm >/dev/null 2>&1; then pm_install npm >>"$LOG" 2>&1 || true; fi
  fi
  node_ok && command -v npm >/dev/null 2>&1 || die "Could not install Node.js 20+. Install it from https://nodejs.org/en/download and run this again."
  ok "Node.js $(node -p process.versions.node) $(dim "$(tilde "$(command -v node)")")"
}

ensure_git() {
  if git_ok; then ok "git $(git --version | awk '{print $3}')"; return; fi
  warn "git not found; installing it"
  [ "$INSTALL_DEPS" = 1 ] || die "Install git, or run without --no-install-deps."
  if [ -z "$LOG" ]; then LOG="$(mktemp)"; fi
  if [ "$OS" = macos ] && [ "$PM" != brew ]; then
    install_clt_git || die "git is still missing. Finish the Command Line Tools install, then run this again."
  else
    pm_install git || die "Could not install git. Install it with your package manager and run this again."
  fi
  hash -r 2>/dev/null || true
  git_ok || die "git is still missing after the install. Open a new terminal and run this again."
  ok "git $(git --version | awk '{print $3}')"
}

# Claude Code: the official installer (no sudo). Skipped quietly if it fails; setup explains.
ensure_claude() {
  if command -v claude >/dev/null 2>&1; then ok "Claude Code"; return; fi
  if [ "$INSTALL_DEPS" != 1 ]; then warn "Claude Code CLI not found"; note "Install: $(fix_for claude)"; return; fi
  if run_try "Installing Claude Code" sh -c 'curl -fsSL https://claude.ai/install.sh | bash'; then
    PATH="$HOME/.local/bin:$HOME/.claude/bin:$PATH"; export PATH
    if command -v claude >/dev/null 2>&1; then ok "Claude Code installed $(dim "sign in later with: claude")"; return; fi
  fi
  warn "Claude Code could not be installed automatically"
  note "Install: $(fix_for claude)"
}

node_ok() { command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' 2>/dev/null; }

check_prereqs() {
  NODE_HOME="$JARVIS_CONFIG_DIR/node"
  # The config dir holds secrets; create it private (the daemon checks for go-rwx).
  if [ ! -d "$JARVIS_CONFIG_DIR" ]; then (umask 077 && mkdir -p "$JARVIS_CONFIG_DIR"); fi
  # A private Node from an earlier run comes first.
  if [ -x "$NODE_HOME/bin/node" ]; then PATH="$NODE_HOME/bin:$PATH"; export PATH; fi
  ensure_git
  ensure_node
  ensure_claude
  # Tailscale and whisper.cpp are set up by `jarvis setup` (it installs them with Homebrew).
  if command -v tailscale >/dev/null 2>&1; then ok "Tailscale"; else step "Tailscale $(dim "next, in jarvis setup")"; fi
  if command -v whisper-server >/dev/null 2>&1; then ok "whisper.cpp"; else step "whisper.cpp $(dim "optional voice, next in jarvis setup")"; fi
}

# ---------- code ----------

fetch_code() {
  # The config dir holds secrets; create it private (the daemon checks for go-rwx).
  if [ ! -d "$JARVIS_CONFIG_DIR" ]; then (umask 077 && mkdir -p "$JARVIS_CONFIG_DIR"); fi
  if [ "$IN_PLACE" = 1 ]; then
    LOG="$JARVIS_CONFIG_DIR/install.log"
    : >"$LOG"
    REV="$(git -C "$JARVIS_DIR" rev-parse --short HEAD)"
    dirty=""
    if [ -n "$(git -C "$JARVIS_DIR" status --porcelain --untracked-files=no 2>/dev/null)" ]; then dirty=" $(dim "+ uncommitted changes")"; fi
    ok "Using this checkout $(tilde "$JARVIS_DIR") ($REV)$dirty"
    return
  fi
  mkdir -p "$(dirname "$JARVIS_DIR")"
  if [ -d "$JARVIS_DIR/.git" ]; then
    if [ -n "$(git -C "$JARVIS_DIR" status --porcelain --untracked-files=no 2>/dev/null)" ]; then
      die "$(tilde "$JARVIS_DIR") has local changes. Commit or stash them, or use --dir for a fresh copy."
    fi
    git -C "$JARVIS_DIR" remote set-url origin "$JARVIS_REPO"
    action="Updated"
  elif [ -e "$JARVIS_DIR" ] && [ -n "$(ls -A "$JARVIS_DIR" 2>/dev/null)" ]; then
    die "$(tilde "$JARVIS_DIR") exists and is not a Jarvis checkout. Move it, or pick another place with --dir."
  else
    mkdir -p "$JARVIS_DIR"
    git -C "$JARVIS_DIR" init -q
    git -C "$JARVIS_DIR" remote add origin "$JARVIS_REPO"
    action="Cloned"
  fi
  LOG="$JARVIS_DIR/.jarvis-install.log"
  : >"$LOG"
  before="$(git -C "$JARVIS_DIR" rev-parse -q --verify HEAD 2>/dev/null || true)"
  run_logged "Fetching $JARVIS_REF from $(printf '%s' "$JARVIS_REPO" | sed "s#^https://github.com/##; s#\.git\$##; s#^$HOME#~#")" "" git -C "$JARVIS_DIR" fetch -q --depth 1 origin "$JARVIS_REF"
  git -C "$JARVIS_DIR" -c advice.detachedHead=false checkout -q --force --detach FETCH_HEAD
  : >"$JARVIS_DIR/.jarvis-installed"
  REV="$(git -C "$JARVIS_DIR" rev-parse --short HEAD)"
  if [ "$before" = "$(git -C "$JARVIS_DIR" rev-parse HEAD)" ]; then action="Already at"; fi
  ok "$action $JARVIS_REF ($REV) in $(tilde "$JARVIS_DIR")"
}

# Dependencies are reinstalled only when the lockfile or Node's major version changed.
install_deps() {
  stamp_file="$JARVIS_DIR/node_modules/.jarvis-deps"
  if [ -f "$JARVIS_DIR/package-lock.json" ]; then
    stamp="$(git -C "$JARVIS_DIR" hash-object package-lock.json) node$(node -p 'process.versions.node.split(".")[0]')"
    mode=ci
  else
    stamp="nolock $(git -C "$JARVIS_DIR" rev-parse HEAD) node$(node -p 'process.versions.node.split(".")[0]')"
    mode=install
  fi
  if [ -f "$stamp_file" ] && [ "$(cat "$stamp_file")" = "$stamp" ]; then
    ok "Dependencies up to date"
    return
  fi
  cd "$JARVIS_DIR"
  # Only what the daemon and the phone app need (not the desktop shell).
  run_logged "Installing dependencies (npm $mode)" "Installed dependencies" env ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm "$mode" --no-audit --no-fund --include=dev \
    -w packages/protocol -w apps/jarvis-daemon -w apps/jarvis-app
  printf '%s\n' "$stamp" >"$stamp_file"
}

# Rebuilt only when the checked-out commit changed.
build() {
  stamp_file="$JARVIS_DIR/apps/jarvis-daemon/dist/.jarvis-build"
  head="$(git -C "$JARVIS_DIR" rev-parse HEAD)"
  # In place the working tree may differ from HEAD: always build.
  if [ "$IN_PLACE" = 1 ]; then head="in-place $(now)"; fi
  if [ -f "$stamp_file" ] && [ "$(cat "$stamp_file")" = "$head" ] && [ -f "$JARVIS_DIR/apps/jarvis-app/dist/index.html" ]; then
    ok "Build up to date"
    return
  fi
  cd "$JARVIS_DIR"
  run_logged "Building the daemon" "Built the daemon" npm run build -w @superskill/jarvis-daemon
  run_logged "Building the phone app" "Built the phone app" npm run build -w @superskill/jarvis-app
  printf '%s\n' "$head" >"$stamp_file"
}

# ---------- launcher ----------

SHIM_MARK="# jarvis launcher, written by install.sh"

sq() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }

write_shim() {
  SHIM="$JARVIS_BIN_DIR/jarvis"
  entry="$JARVIS_DIR/apps/jarvis-daemon/bin/jarvis.mjs"
  mkdir -p "$JARVIS_BIN_DIR"
  # An old `npm link` of Jarvis (a symlink to some jarvis.mjs) is ours to replace.
  if [ -L "$SHIM" ] && case "$(readlink "$SHIM")" in *jarvis-daemon/bin/jarvis.mjs) true ;; *) false ;; esac; then
    rm -f "$SHIM"
    note "Replaced the old npm link at $(tilde "$SHIM")"
  fi
  if [ -e "$SHIM" ] && ! grep -q "$SHIM_MARK" "$SHIM" 2>/dev/null; then
    warn "$(tilde "$SHIM") exists and was not written by this installer; leaving it alone."
    note "Remove it (it may be an old \`npm link\`) and run this again to use the new launcher."
    SHIM="$JARVIS_BIN_DIR/.jarvis-launcher"
  fi
  tmp="$SHIM.tmp.$$"
  {
    printf '#!/bin/sh\n%s. Re-run the installer to update.\n' "$SHIM_MARK"
    printf 'entry=%s\n' "$(sq "$entry")"
    printf 'fallback_node=%s\n' "$(sq "$(command -v node)")"
    # The Node.js the installer checked comes first; `node` on PATH only if it is gone.
    # shellcheck disable=SC2016 # these lines are written into the launcher verbatim
    printf 'if [ -x "$fallback_node" ]; then exec "$fallback_node" "$entry" "$@"; fi\n'
    # shellcheck disable=SC2016
    printf 'exec node "$entry" "$@"\n'
  } >"$tmp"
  chmod 755 "$tmp"
  mv -f "$tmp" "$SHIM"
  # A fallback launcher from an earlier run is a second copy of the command: drop it.
  if [ "$SHIM" = "$JARVIS_BIN_DIR/jarvis" ]; then rm -f "$JARVIS_BIN_DIR/.jarvis-launcher" "$JARVIS_BIN_DIR/.jarvis-launcher.installed.bak"; fi
  VERSION="$("$SHIM" --version)"
  ok "Launcher $(tilde "$SHIM") $(dim "v$VERSION")"
}

path_hint() {
  SHIM_ON_PATH=1
  case ":$PATH:" in
    *":$JARVIS_BIN_DIR:"*) return ;;
  esac
  SHIM_ON_PATH=0
  dir="$JARVIS_BIN_DIR"
  case "$dir" in "$HOME"/*) dir="\$HOME/${dir#"$HOME"/}" ;; esac
  line="export PATH=\"$dir:\$PATH\"  # added by the Jarvis installer"
  case "$(basename "${SHELL:-sh}")" in
    zsh) rcs="$HOME/.zshrc" ;;
    bash) if [ "$OS" = macos ]; then rcs="$HOME/.bash_profile $HOME/.bashrc"; else rcs="$HOME/.bashrc"; fi ;;
    fish) rcs="" ; fish_rc="$HOME/.config/fish/conf.d/jarvis.fish" ;;
    *) rcs="$HOME/.profile" ;;
  esac
  if [ "$INSTALL_DEPS" != 1 ]; then
    warn "$(tilde "$JARVIS_BIN_DIR") is not on your PATH. Add: $line"
    return
  fi
  added=""
  for rc in $rcs; do
    if ! grep -qs "added by the Jarvis installer" "$rc"; then printf '\n%s\n' "$line" >>"$rc"; fi
    added="$added $(tilde "$rc")"
  done
  if [ -n "${fish_rc:-}" ]; then
    mkdir -p "$(dirname "$fish_rc")"
    printf 'fish_add_path %s\n' "$JARVIS_BIN_DIR" >"$fish_rc"
    added=" $(tilde "$fish_rc")"
  fi
  SHIM_ON_PATH=1
  ok "Added $(tilde "$JARVIS_BIN_DIR") to PATH in$added $(dim "(new terminals pick it up)")"
}

# ---------- desktop app (macOS) ----------

DESKTOP_APP=""
install_desktop() {
  [ "$OS" = macos ] || return 0
  [ "$DESKTOP" = 1 ] || { step "Desktop app $(dim "skipped (--no-desktop)")"; return 0; }
  [ -f "$JARVIS_DIR/apps/jarvis-desktop/scripts/install-mac.sh" ] || return 0
  section "Desktop app"
  if ! ask_yn "Build and install the Jarvis desktop app (menu bar, talk key, voice pill; a few minutes the first time)?" y; then
    step "Desktop app $(dim "skipped; later: npm run install:mac -w apps/jarvis-desktop")"
    return 0
  fi
  if ! command -v cargo >/dev/null 2>&1; then
    if [ "$INSTALL_DEPS" = 1 ] && command -v brew >/dev/null 2>&1; then
      run_logged "Installing Rust (brew install rust)" "Installed Rust" brew install rust
    else
      warn "The desktop app needs Rust (cargo). Install it (brew install rust or https://rustup.rs), then run this again."
      return 0
    fi
  fi
  cd "$JARVIS_DIR"
  run_logged "Installing the desktop app's dependencies" "Desktop dependencies ready" npm install --no-audit --no-fund --include=dev -w apps/jarvis-desktop
  if run_try "Building and installing Jarvis.app (release build)" sh apps/jarvis-desktop/scripts/install-mac.sh --no-open; then
    for d in /Applications "$HOME/Applications"; do
      if [ -d "$d/Jarvis.app" ]; then DESKTOP_APP="$d/Jarvis.app"; break; fi
    done
    ok "Installed $(tilde "${DESKTOP_APP:-Jarvis.app}")"
    note "macOS asks for the microphone the first time you talk to it: allow it."
  else
    warn "The desktop app did not build; see $(tilde "$LOG"). Jarvis works without it (phone and browser)."
  fi
}

# ---------- uninstall ----------

uninstall() {
  say "${BOLD}Jarvis uninstall${RESET}"
  shim="$JARVIS_BIN_DIR/jarvis"
  if [ "$IN_PLACE" = 1 ]; then
    note "Run from your checkout: $(tilde "$JARVIS_DIR") itself is kept; ~/.jarvis/app is removed if it exists."
    JARVIS_DIR="$HOME/.jarvis/app"
  fi
  if [ -d "$JARVIS_DIR" ] && [ ! -f "$JARVIS_DIR/.jarvis-installed" ]; then
    die "$(tilde "$JARVIS_DIR") was not created by this installer; not removing it."
  fi
  case "$JARVIS_DIR" in "" | / | "$HOME" | "$HOME/") die "Refusing to remove $JARVIS_DIR" ;; esac
  if ! ask_yn "Remove $(tilde "$JARVIS_DIR") and the jarvis launcher?" y; then
    say "Nothing removed."
    return
  fi

  # Stop the login service first so it does not restart a missing launcher.
  plist="$HOME/Library/LaunchAgents/com.superskill.jarvis.plist"
  unit="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/jarvis.service"
  if [ "$OS" = macos ] && [ -f "$plist" ]; then
    launchctl bootout "gui/$(id -u)/com.superskill.jarvis" 2>/dev/null || true
    rm -f "$plist"
    ok "Removed the login service"
  elif [ "$OS" = linux ] && [ -f "$unit" ]; then
    systemctl --user disable --now jarvis >/dev/null 2>&1 || true
    rm -f "$unit"
    systemctl --user daemon-reload >/dev/null 2>&1 || true
    ok "Removed the login service"
  fi

  if [ -f "$HOME/.claude/skills/superskill/.superskill-pack" ] && [ -f "$JARVIS_DIR/install.sh" ]; then
    if ask_yn "Also remove the superskill skills from ~/.claude/skills?" n; then
      bash "$JARVIS_DIR/install.sh" --uninstall >/dev/null && ok "Removed the skill pack"
    else
      note "Kept the skill pack in ~/.claude/skills."
    fi
  fi

  for f in "$shim" "$JARVIS_BIN_DIR/.jarvis-launcher" "$JARVIS_BIN_DIR/.jarvis-launcher.installed.bak"; do
    if [ -f "$f" ] && grep -q "$SHIM_MARK" "$f" 2>/dev/null; then rm -f "$f" && ok "Removed $(tilde "$f")"; fi
  done
  if [ -L "$shim" ] && case "$(readlink "$shim")" in *jarvis-daemon/bin/jarvis.mjs) true ;; *) false ;; esac; then
    rm -f "$shim" && ok "Removed the npm link $(tilde "$shim")"
  fi

  if [ "$OS" = macos ]; then
    for app in /Applications/Jarvis.app "$HOME/Applications/Jarvis.app"; do
      if [ -d "$app" ] && grep -qs "io.github.yigitoo.jarvis" "$app/Contents/Info.plist"; then
        osascript -e 'tell application id "io.github.yigitoo.jarvis" to quit' >/dev/null 2>&1 || true
        sleep 1
        rm -rf "$app" && ok "Removed $(tilde "$app")"
      fi
    done
  fi
  if [ -d "$JARVIS_DIR" ]; then rm -rf "$JARVIS_DIR" && ok "Removed $(tilde "$JARVIS_DIR")"; fi

  if [ -d "$JARVIS_CONFIG_DIR" ]; then
    note "Your config, paired devices, brain notes and speech models are in $(tilde "$JARVIS_CONFIG_DIR")."
    if ask_yn "Remove $(tilde "$JARVIS_CONFIG_DIR") too? This cannot be undone." n; then
      rm -rf "$JARVIS_CONFIG_DIR" && ok "Removed $(tilde "$JARVIS_CONFIG_DIR")"
      if [ "$OS" = macos ]; then
        for d in "$HOME/Library/Application Support/io.github.yigitoo.jarvis" "$HOME/Library/WebKit/io.github.yigitoo.jarvis" "$HOME/Library/Caches/io.github.yigitoo.jarvis"; do
          if [ -d "$d" ]; then rm -rf "$d" && ok "Removed $(tilde "$d")"; fi
        done
      fi
    else
      ok "Kept $(tilde "$JARVIS_CONFIG_DIR")"
    fi
  fi
  if command -v tailscale >/dev/null 2>&1; then note "If you ran tailscale serve for Jarvis: tailscale serve --https=443 off"; fi
  say "Jarvis is uninstalled."
}

main "$@"
