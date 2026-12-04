# Library references

One file per library. Each covers: role in the stack, when to use / avoid, install, the API you actually need, taste rules, and gotchas. Facts were checked against each repository's source in December 2026; when a detail matters, verify against current docs or `scripts/fetch-sources.sh`.

| # | Library | File | Layer | Official agent skill / MCP |
|---|---|---|---|---|
| 1 | Motion | [motion.md](motion.md) | L4 engine | `npx motion-ai` (skill + MCP `https://mcp.motion.dev`), `motion.dev/llms.txt` |
| 2 | GSAP | [gsap.md](gsap.md) | L4 engine | - |
| 3 | AutoAnimate | [auto-animate.md](auto-animate.md) | L4 engine | - |
| 4 | shadcn/ui | [shadcn.md](shadcn.md) | L2 system | `npx skills add shadcn/ui`, shadcn MCP |
| 5 | Radix Primitives (+ Base UI, React Aria) | [radix.md](radix.md) | L1 primitives | - |
| 6 | coss ui / Origin UI | [coss-originui.md](coss-originui.md) | L2 system | skills in `origin-space/originui/apps/ui/skills` |
| 7 | Animate UI | [animate-ui.md](animate-ui.md) | L5 animated primitives | `animate-ui` skill in its repo |
| 8 | Motion Primitives | [motion-primitives.md](motion-primitives.md) | L5 | - |
| 9 | Magic UI | [magicui.md](magicui.md) | L5 | `magic-ui` skill in its repo, Magic UI MCP |
| 10 | React Bits | [react-bits.md](react-bits.md) | L5 | React Bits MCP |
| 11 | Sonner | [sonner.md](sonner.md) | L3 | - (sonner.md includes the full setup, styling, troubleshooting and API guide) |
| 12 | Vaul | [vaul.md](vaul.md) | L3 | - |
| 13 | cmdk | [cmdk.md](cmdk.md) | L3 | - |

**Division of labor with official skills:** ui-taste decides *which* tool, *how much* motion and *what good looks like*. When an official skill for the chosen library is installed, defer to it for that library's API specifics.
