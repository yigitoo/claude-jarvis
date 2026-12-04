# shadcn/ui

`shadcn-ui/ui` - not a dependency but a **distribution system**: the CLI copies component source into your project; you own and edit it. CLI **v4.x** (Dec 2026). It is also the delivery mechanism for every L5 registry in this skill.

## State of the world (2026)
- **Three bases**: Base UI (**default** since July 2026), Radix (fully supported, `-b radix`), React Aria (`--base aria`). Also a `ui-sdk` base. Each component exists per base; APIs differ slightly (`asChild` vs `render`).
- **Styles**: Vega, Nova, Maia, Lyra, Mira, Luma, Rhea, Sera (+ legacy new-york). Presets bundle style + theme + fonts: `npx shadcn@latest init --preset <code>`, `apply <code>` for existing projects, `apply <code> --only theme`.
- `cn` moved to the `cn` package (`import { cn } from "cn"`); `migrate cn` converts old projects.
- New components worth knowing: `field`, `input-group`, `item`, `empty`, `spinner`, `kbd`, `button-group`, `toast` (Base UI), chat primitives (`message-scroller`, `message`, `bubble`, `attachment`, `marker`), `trace` for agent activity, `questionnaire`, and **typeset** for rendered HTML/markdown.
- Any public GitHub repo can be a registry (`owner/repo/item`); private ones via the GitHub CLI or a token.

## Commands you'll use
```bash
npx shadcn@latest init                       # or create
npx shadcn@latest info --json                # base, aliases, installed components, icon lib
npx shadcn@latest add dialog drawer command  # --dry-run / --diff / --overwrite
npx shadcn@latest search @shadcn -q "date"
npx shadcn@latest view @magicui/marquee
npx shadcn@latest docs combobox
npx shadcn@latest migrate radix|rtl|icons|base-color|cn
```

## Composition rules (from the official skill - follow them)
- Layout with `flex`/`grid` + `gap-*`; no `space-y-*`. `size-*` for squares. `truncate` shorthand.
- Semantic colors only; no manual `dark:` overrides; no `z-index` on overlays.
- Forms: `FieldGroup` > `Field` > `FieldLabel` + control + `FieldDescription`; invalid = `data-invalid` on Field + `aria-invalid` on control.
- 2-7 options: `ToggleGroup`, not a loop of Buttons. Grouped checkboxes/radios: `FieldSet` + `FieldLegend`.
- Items live inside their groups (`SelectGroup`, `DropdownMenuGroup`, `CommandGroup`); `TabsTrigger` inside `TabsList`.
- `Dialog`/`Sheet`/`Drawer` always have a Title (`sr-only` if hidden).
- Button has no loading prop: compose `Spinner` + `data-icon` + `disabled`. Icons in buttons: `data-icon="inline-start|inline-end"`, no size classes.
- Callouts = `Alert`, empty = `Empty`, placeholders = `Skeleton`, labels = `Badge`, dividers = `Separator`.
- Toasts: Base UI/UI SDK projects use the `toast` component; Radix/React Aria projects use Sonner.

## Taste rules
- Customize through the theme (CSS variables, `--radius`, fonts) and variants before editing component internals.
- Add a variant with `cva` in the component file rather than repeating className overrides at call sites.
- Keep components in `components/ui` close to upstream so `shadcn add --diff` stays useful; put compositions in `components/` (feature folders).
- Before writing a custom component, `npx shadcn@latest search` across `@shadcn` and community registries.

## Agent resources
Official skill: `npx skills add shadcn/ui` (reads `components.json`, runs `info --json`, enforces the rules above). MCP server: `npx shadcn@latest mcp init --client claude` (or `cursor`, `vscode`). Docs: https://ui.shadcn.com/docs
