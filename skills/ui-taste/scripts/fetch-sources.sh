#!/usr/bin/env bash
# ui-taste: shallow-clone (or update) the source of every library this skill routes to,
# so an agent can grep real, current APIs instead of guessing.
# Usage: bash fetch-sources.sh [target-dir]   (default: ~/.cache/ui-taste/sources)
set -euo pipefail

TARGET="${1:-${UI_TASTE_SOURCES:-$HOME/.cache/ui-taste/sources}}"
mkdir -p "$TARGET"

REPOS=(
  motiondivision/motion
  greensock/GSAP
  formkit/auto-animate
  shadcn-ui/ui
  radix-ui/primitives
  origin-space/originui
  animate-ui/animate-ui
  ibelick/motion-primitives
  magicuidesign/magicui
  DavidHDev/react-bits
  emilkowalski/sonner
  emilkowalski/vaul
  dip/cmdk
)

for repo in "${REPOS[@]}"; do
  dir="$TARGET/${repo//\//__}"
  if [ -d "$dir/.git" ]; then
    echo "update  $repo"
    git -C "$dir" pull --quiet --depth 1 --rebase 2>/dev/null || echo "  (update failed, keeping existing copy)"
  else
    echo "clone   $repo"
    # blob filter keeps big media out (react-bits and motion ship large assets)
    git clone --quiet --depth 1 --filter=blob:limit=1m "https://github.com/$repo.git" "$dir" || echo "  (clone failed)"
  fi
done

cat <<EOF

Sources are in: $TARGET
Where to look first:
  shadcn components (per base) .... shadcn-ui__ui/apps/v4/registry/bases/{base,radix,aria}/ui/
  shadcn docs + changelog ........ shadcn-ui__ui/apps/v4/content/docs/
  Motion changelog ............... motiondivision__motion/CHANGELOG.md
  Magic UI components ............ magicuidesign__magicui/apps/www/registry/magicui/
  Motion Primitives .............. ibelick__motion-primitives/components/core/
  React Bits (TS + Tailwind) ..... DavidHDev__react-bits/src/ts-tailwind/
  Animate UI skill + packages .... animate-ui__animate-ui/skills/animate-ui/ , packages/react/
  coss ui / Origin legacy ........ origin-space__originui/packages/ui/src/components/ , apps/origin/registry/
  GSAP plugins ................... greensock__GSAP/src/
EOF
