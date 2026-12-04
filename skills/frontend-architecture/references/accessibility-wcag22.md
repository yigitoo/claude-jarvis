# Accessibility: WCAG 2.2 AA in practice

Reference for `frontend-architecture`. Target: **WCAG 2.2 Level AA** (W3C Recommendation since October 2023; WCAG 3 is still a working draft and not a conformance target). Legal context that makes this non-optional for many products: the European Accessibility Act applies to many consumer-facing digital products and services in the EU from 28 June 2025 (via EN 301 549, which references WCAG); US ADA cases routinely cite WCAG AA.

Automated tools catch only part of WCAG. Every new flow gets: automated scan + keyboard pass + screen-reader smoke test.

## 1. Baseline for every screen

| Area | Rule |
|---|---|
| Semantics | Native elements first: `button`, `a href`, `nav`, `main`, `header`, `footer`, `label`, `fieldset/legend`, `table` for tabular data. One `h1`, headings in order. |
| ARIA | Only to fill gaps, following the ARIA Authoring Practices Guide (APG) pattern for the widget. No ARIA is better than wrong ARIA. |
| Keyboard | Everything operable with keyboard alone; logical focus order; no keyboard traps except intentional modal traps with Escape. |
| Focus visible | A clearly visible focus indicator on every focusable element (`:focus-visible`), not removed by resets. |
| Contrast | Text 4.5:1; large text (>= 24 px, or >= 18.66 px bold) 3:1; UI component boundaries and meaningful graphics 3:1. |
| Color | No information by color alone (errors have text/icon, charts have labels/patterns). |
| Images | Meaningful images have `alt`; decorative ones `alt=""`; icon-only buttons have an accessible name. |
| Forms | Visible labels bound to inputs; required state indicated in text; errors in text, linked via `aria-describedby`; focus first error on submit. |
| Status | Async results, toasts and errors announced via `role="status"` / `aria-live="polite"` (or `role="alert"` for urgent). |
| Motion | Respect `prefers-reduced-motion` (see `ui-taste` motion budget); nothing flashes more than 3 times per second. |
| Reflow and zoom | Works at 320 CSS px width and 200% text zoom without horizontal scrolling for text content. |
| Language | `lang` on `<html>`; `lang` on inline passages in another language. |
| Titles | Unique, descriptive `<title>` per route; update it on client-side navigation. |

## 2. What WCAG 2.2 added (and what developers miss)

From W3C "What's New in WCAG 2.2":

| SC | Level | What to do |
|---|---|---|
| 2.4.11 Focus Not Obscured (Minimum) | AA | Sticky headers/footers, cookie bars and chat widgets must not entirely hide the focused element. |
| 2.4.12 Focus Not Obscured (Enhanced) | AAA | No part of the focused element hidden. |
| 2.4.13 Focus Appearance | AAA | Focus indicator area and contrast minimums. |
| 2.5.7 Dragging Movements | AA | Every drag action has a single-pointer alternative (buttons, click-to-place). |
| 2.5.8 Target Size (Minimum) | AA | Pointer targets at least 24x24 CSS px, or spaced so a 24 px circle around each does not overlap another; exceptions for inline links, equivalents and essential cases. |
| 3.2.6 Consistent Help | A | Help/contact mechanisms appear in the same relative order across pages. |
| 3.3.7 Redundant Entry | A | Do not make users re-enter information given earlier in the same process (prefill or offer to select it). |
| 3.3.8 Accessible Authentication (Minimum) | AA | No cognitive function test to log in: allow paste and password managers, support passkeys or email links; CAPTCHAs need an alternative. |
| 3.3.9 Accessible Authentication (Enhanced) | AAA | No object/personal-content recognition either. |

Removed: 4.1.1 Parsing (obsolete in 2.2).

### Code for the AA ones

**2.4.11 Focus not obscured** - sticky header of 64 px:

```css
html { scroll-padding-top: 72px; }          /* focused/anchored elements scroll clear of the header */
html { scroll-padding-bottom: 80px; }       /* if there is a sticky footer/cookie bar */
```

Also: cookie banners must not cover focusable content indefinitely; dismiss on Escape or place them so they do not overlap.

**2.5.7 Dragging alternative** - sortable list:

```tsx
<li>
  <span aria-hidden="true" className="drag-handle" {...dragHandleProps} />
  {item.name}
  <button onClick={() => move(index, index - 1)} disabled={index === 0} aria-label={`Move ${item.name} up`}>Up</button>
  <button onClick={() => move(index, index + 1)} disabled={index === last} aria-label={`Move ${item.name} down`}>Down</button>
</li>
```

dnd-kit ships keyboard sensors and screen-reader announcements; enable them, and still provide the buttons for pointer users who cannot drag.

**2.5.8 Target size** - icon buttons:

```css
.icon-button { min-inline-size: 24px; min-block-size: 24px; }  /* WCAG floor */
@media (pointer: coarse) { .icon-button { min-inline-size: 44px; min-block-size: 44px; } } /* platform guidance */
```

Design to platform sizes (44 pt Apple HIG, 48 dp Material) on touch; never go below 24 px.

**3.3.8 Accessible authentication**:

```html
<input type="email" autocomplete="username" />
<input type="password" autocomplete="current-password" />   <!-- never block paste -->
<input autocomplete="one-time-code" inputmode="numeric" />   <!-- OTP: allow paste and autofill -->
```

Offer passkeys (WebAuthn) or magic links where possible.

## 3. Widget patterns

Prefer a headless library that implements APG patterns (Radix, React Aria, Base UI, Headless UI, Ark) over hand-rolling. If you must hand-roll, follow APG exactly.

### Dialog (modal)

Requirements: `role="dialog"` + `aria-modal="true"` (or native `<dialog>` with `showModal()`), labelled by its heading, focus moves inside on open, Tab cycles within, Escape closes, focus returns to the trigger on close, background inert.

```tsx
// Native <dialog> handles inertness, Escape and top layer.
function ConfirmDelete({ open, onClose, onConfirm, name }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby="del-title" onClose={onClose}>
      <h2 id="del-title">Delete {name}?</h2>
      <p>This removes the project and its 12 files. You cannot undo this.</p>
      <button autoFocus onClick={onClose}>Cancel</button>
      <button onClick={onConfirm}>Delete project</button>
    </dialog>
  );
}
```

Focus return: browsers restore focus to the previously focused element when a modal `<dialog>` closes in current engines; verify in your target browsers and restore manually if the trigger was removed from the DOM.

### Live announcements

```tsx
// Mounted once at app root; content changes are announced.
<div role="status" aria-live="polite" className="sr-only">{statusMessage}</div>
```

The live region must exist in the DOM before its text changes; inserting a region with text already inside is often not announced.

### Route change (SPA)

On client navigation: update `document.title`, move focus to the new page's `h1` (with `tabIndex={-1}`) or announce the title in a live region. Next.js App Router announces route changes; verify rather than assume.

### Disclosure, tabs, menus, comboboxes

| Widget | Key points (APG) |
|---|---|
| Disclosure | `button` with `aria-expanded`, `aria-controls` |
| Tabs | `role="tablist/tab/tabpanel"`, arrow keys move between tabs, Tab moves into panel, roving tabindex |
| Menu button | Only for action menus (not navigation); arrow keys, Escape returns focus to button |
| Combobox | `role="combobox"`, `aria-expanded`, `aria-activedescendant`; hardest pattern - use a library |
| Toast | Polite live region; do not auto-dismiss toasts that contain actions, or give enough time (2.2.1) |

## 4. Test scripts

### Automated (every e2e, CI)

```ts
const results = await new AxeBuilder({ page })
  .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
  .analyze();
expect(results.violations).toEqual([]);
```

Plus `eslint-plugin-jsx-a11y` (or the framework's a11y lint) in CI.

### Keyboard pass (5 minutes per new flow)

1. Unplug the mouse mentally. Start at the top of the page, press Tab repeatedly.
2. Every interactive element is reachable, in visual order, with a visible focus ring.
3. Focused elements are never fully hidden by sticky UI (2.4.11).
4. Enter/Space activate buttons; Enter follows links; arrows work inside composite widgets.
5. Open every dialog/menu: focus moves in, Escape closes, focus returns.
6. Submit forms with errors: focus lands on the first error; the error text is read with the field.
7. Complete the whole flow (the acceptance criterion) without the mouse.

### Screen-reader smoke test (10 minutes per new flow)

Use VoiceOver (macOS: Cmd+F5; iOS: Settings > Accessibility) with Safari, or NVDA (free) with Firefox/Chrome on Windows.

1. Navigate by headings (VO+Cmd+H / NVDA H): the outline makes sense.
2. Navigate by landmarks: `main`, `nav`, `header`, `footer` present.
3. Every control announces a name, role and state ("Starred, toggle button, pressed").
4. Images announce useful alt text or nothing.
5. Trigger an async action: the result is announced.
6. Trigger a validation error: it is announced and associated with its field.

Record findings in the report; serious and critical issues block DONE.

## 5. Common rationalizations

| Excuse | Reality |
|---|---|
| "axe is green" | It cannot judge focus order, meaningful alt text, or announcement timing. Do the manual passes. |
| "We'll add aria-label everywhere" | ARIA overrides native semantics and is often wrong. Use native elements first. |
| "Nobody uses keyboard only" | Screen-reader, switch and power users do, and so do your tests. |
| "Drag and drop is the feature" | 2.5.7 requires a single-pointer alternative. Add buttons. |
| "Block paste on password confirm for security" | Fails 3.3.8 and hurts password-manager users. Allow paste. |
| "Our design system is accessible" | Components are; your composition may not be. Test the flow. |
