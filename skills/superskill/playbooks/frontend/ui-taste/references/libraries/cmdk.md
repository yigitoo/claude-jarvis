# cmdk (⌘K)

`dip/cmdk` (Paco Coursey) - fast, unstyled, composable command menu for React that also works as an accessible combobox. **v1.1**. MIT. Powers shadcn's `command` component.

## Use for
Command palettes, global search, quick actions, slash menus, searchable selects/comboboxes, emoji/icon pickers.

## Install
```bash
npx shadcn@latest add command    # Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandShortcut, CommandSeparator
# or: npm i cmdk
```
```tsx
const [open, setOpen] = useState(false)
useEffect(() => {
  const down = (e: KeyboardEvent) => {
    if (e.key === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((o) => !o) }
  }
  document.addEventListener("keydown", down)
  return () => document.removeEventListener("keydown", down)
}, [])

<CommandDialog open={open} onOpenChange={setOpen}>
  <CommandInput placeholder="Type a command or search..." />
  <CommandList>
    <CommandEmpty>No results found.</CommandEmpty>
    <CommandGroup heading="Navigation">
      <CommandItem keywords={["home", "start"]} onSelect={() => go("/")}>Dashboard<CommandShortcut>G D</CommandShortcut></CommandItem>
    </CommandGroup>
  </CommandList>
</CommandDialog>
```
Raw cmdk props worth knowing: `shouldFilter={false}` (you filter, e.g. server search), custom `filter`, `loop`, `value`/`onValueChange` (controlled highlight), `vimBindings`, `disablePointerSelection`, item `keywords`, `forceMount`.

## Taste rules
- Open instantly (or <= 100 ms fade + scale 0.98): it's used all day from the keyboard. No bouncy springs, no stagger.
- Show keyboard shortcuts in items; group by intent (Navigation, Actions, Recent); put Recent first when the input is empty.
- Keep it to one level; nested pages only for large action sets (push/pop with Backspace).
- For async search: `shouldFilter={false}`, debounce 150-250 ms, show a quiet loading row, keep previous results while loading.
- Global ⌘K also needs a visible entry point (search button with `<Kbd>⌘K</Kbd>`) for discoverability.

## Gotchas
- `CommandItem` values must be unique (cmdk uses them for selection) - add an id to the value if labels repeat.
- Items must be inside `CommandList` -> `CommandGroup` (shadcn rule).
- Large lists (> ~2k items): virtualize or search server-side; cmdk filters in the client.

Docs: https://cmdk.paco.me
