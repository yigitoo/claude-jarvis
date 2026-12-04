#!/bin/sh
# Builds the Jarvis desktop app from this checkout and installs it into /Applications
# (or ~/Applications when /Applications is not writable). Run it again to update: it quits
# the running app, swaps the bundle in place and reopens it. Settings live outside the bundle
# (~/Library/Application Support/io.github.yigitoo.jarvis), so they survive every update.
#
#   npm run install:mac -w apps/jarvis-desktop        # or: sh apps/jarvis-desktop/scripts/install-mac.sh
#   --no-open   install without launching it
set -eu

[ "$(uname -s)" = Darwin ] || { echo "macOS only." >&2; exit 1; }
here="$(cd "$(dirname "$0")/.." && pwd)"
open_after=1
[ "${1:-}" = "--no-open" ] && open_after=0

cd "$here"
echo "Building Jarvis.app (release; the first build takes a few minutes)..."
npm run build:ui --silent
npx tauri build --bundles app

target="$(cd src-tauri && cargo metadata --no-deps --format-version 1 2>/dev/null | sed -n 's/.*"target_directory":"\([^"]*\)".*/\1/p')"
[ -n "$target" ] || target="$here/src-tauri/target"
built="$target/release/bundle/macos/Jarvis.app"
[ -d "$built" ] || { echo "Build finished but $built is missing." >&2; exit 1; }

dest_dir=/Applications
[ -w "$dest_dir" ] || { dest_dir="$HOME/Applications"; mkdir -p "$dest_dir"; }
dest="$dest_dir/Jarvis.app"

# Quit the running copy (dev builds too) so the single-instance lock is free.
osascript -e 'tell application id "io.github.yigitoo.jarvis" to quit' >/dev/null 2>&1 || true
pkill -f "Jarvis.app/Contents/MacOS/" 2>/dev/null || true
pkill -f "target/debug/jarvis-desktop" 2>/dev/null || true
sleep 1

tmp="$dest_dir/.Jarvis.app.new"
rm -rf "$tmp"
ditto "$built" "$tmp"
rm -rf "$dest"
mv "$tmp" "$dest"
version="$(defaults read "$dest/Contents/Info" CFBundleShortVersionString 2>/dev/null || echo "?")"
rev="$(git -C "$here" rev-parse --short HEAD 2>/dev/null || echo "?")"
echo "Installed Jarvis $version ($rev) at $dest"
echo "Update later with: npm run install:mac -w apps/jarvis-desktop"
[ "$open_after" = 1 ] && open "$dest"
exit 0
