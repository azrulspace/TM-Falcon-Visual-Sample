# AGENTS.md — FALCON Operations Console

Read this file before you generate or change any code in this repository. It covers the
project's structure, the style guide used in practice, and the components that already exist.
**Reuse what is listed here before you build anything new** (see §6).

---

## 0. Absolute rules

These rules apply to every change, by every person and every AI tool (Claude, Codex, Cursor, Copilot,
Gemini or any other). They win over every other section, file and habit, and over a tool's own taste.
**If a task cannot be done inside them, stop and ask the project owner. Do not work around them.**

### The source of truth

| What | Where |
| --- | --- |
| Token values | `docs/design-system/tokens.json` |
| Figma | File `TM-Falcon-UI-UX`, page `UI Style Guide`. Ids in `docs/design-system/figma-map.json` |
| CSS | `src/styles/primitives.css`, `src/index.css` (both themes, and the `@theme` block that maps tokens to Tailwind classes) |
| Package for the developer team | `docs/design-system/handoff/` (generated, never edit by hand) |

Nothing else is a source. Do not take values from the Figma page `Old`, a screenshot, or your own preference.

### Always

1. **Colour:** use only the semantic classes in §5.2. Dark is the main theme. Light must work too.
2. **Type:** use only Inter (`font-sans`) and Geist Mono (`font-mono`, for ids, numbers, times and
   code), in weights 400, 500, 600 and 700. Use `text-2xl`, `text-sm`, `text-xs` or a `type-{size}` class.
3. **Spacing, radius, shadow, icons:** follow §5.4 and §5.6. Lucide is the only icon set.
4. **Components:** search §7 first, then reuse or extend. Do not build a second version.
5. **Figma:** every new or imported screen uses the variables and text styles of the style guide (§5.2).
6. **Check:** run `npm test`, `npm run lint` and `npx tsc -p tsconfig.app.json --noEmit` before you say a
   change is done, and report any failure.

### Never

1. Never add a hex, `rgb()`, `hsl()` or `oklch()` colour, a Tailwind palette class (`text-red-500`), a
   primitive (`bg-neutral-carbon`, `var(--falcon-500)`) or a `dark:` class to a component.
2. Never put an opacity on a token class (`bg-primary/10`, `bg-muted/40`) in new code. Tailwind v4 draws
   it, but the colour is not a Figma variable. Use a `-tint` token or a solid token. Older files keep the
   ones they have (counted by the style guard).
3. Never change a token value, rename a token or add one without the owner's written approval in the
   task. **The dark palette is final.**
4. Never add a font, icon set, UI library, CSS-in-JS, gradient, glass effect or new shadow.
5. Never redesign, recolour or "modernise" something the task did not ask for.
6. Never weaken, skip or delete a style test, and never raise a number in
   `docs/design-system/style-baseline.json` to make a test pass. Fix the code.

### How the rules are checked

`npm test` runs `style_guard.test.ts`. It counts forbidden styles per file. Older files keep what they
have today, no file may get worse, and a new file must have none. `npm run style:check` lists the
problems. After a clean up, run `node scripts/style_guard.mjs --lower` to save the lower counts.
`design_tokens.test.ts` and `design_handoff.test.ts` fail when Figma ids, CSS and package differ from
`tokens.json`.

### Changing a token (only with the owner's approval)

1. Change `tokens.json`, then `primitives.css`, both themes in `src/index.css`, and its `@theme` block.
2. Change the same variable in Figma, and `figma-map.json` when it is new.
3. Run `npm run design:handoff` and send the new package to the developer team.
4. Set `tokensSha256` in `style-baseline.json` to the new hash: `shasum -a 256 docs/design-system/tokens.json`.
5. Run the checks above and look at both themes.

### Known gaps in this prototype

The `@theme` block in `src/index.css` maps `text-primary` to the normal text colour and `border-primary`
to the normal border colour (`--text-color-primary`, `--border-color-primary`), not to the action blue as the style guide and the developer package do. `bg-primary`,
`fill-primary` and `ring-primary` are correct. Do not fix this inside another task, because it changes
hundreds of places.

---

## 1. What this project is

FALCON is an operations console for a utility/telecom network: poles, cable spans, IoT devices
and cameras, AI-detected events, investigation cases, risk segments, live video, predictions and
administration. It is a **front-end prototype**: React + Vite + Tailwind, mock data, no real
backend. Backend gaps are shown truthfully in the UI ("Not available yet", "Preview data").

| Layer | Technology |
| --- | --- |
| Framework | React 19, TypeScript ~6 (strict unused checks, `verbatimModuleSyntax`, `erasableSyntaxOnly`) |
| Build | Vite 8, alias `@/` → `src/` |
| Routing | `react-router-dom` v7 (`BrowserRouter` in `main.tsx`, routes in `App.tsx`) |
| Styling | Tailwind CSS **v4** (`@tailwindcss/vite`, configured in CSS, no `tailwind.config`) + CSS variables (shadcn-style tokens), `tw-animate-css`, `shadcn/tailwind.css` |
| Primitives | `@base-ui/react` only (Button, Badge, Dialog, Sheet, Popover, Tooltip, Tabs, Menu, Combobox, Checkbox, Select, Switch, Collapsible) |
| Variants | `class-variance-authority` (`cva`) + `cn()` |
| Icons | `lucide-react` only |
| Maps | `maplibre-gl` (main), `mapbox-gl` (Overview, needs `VITE_MAPBOX_TOKEN`) |
| Command palette | `cmdk` |
| Charts | `recharts` through shadcn `ui/chart.tsx` (History). Older charts are hand-built SVG |
| Lint | `oxlint` (`react/rules-of-hooks` = error) |
| Tests | Node built-in test runner (`node --test`) on `.ts` files, no Jest/Vitest |

### Commands

```bash
npm run dev        # Vite dev server on http://localhost:5173 (tags prototype is on)
npm run build      # tsc -b && vite build && tag-preview leak check
npm run build:demo # same, but WITH the prototype data (tags, sites, assets). Vercel runs this one
npm run lint       # oxlint
npm test           # node --test src/test/*.test.ts, includes the style guard
npm run style:check     # list styles outside the design system
npm run design:handoff  # rebuild the package for the developer team
VITE_TAGS_PREVIEW=false npm run dev  # see production behaviour (tags read only)
```

Before you call a change done, run `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint` and
`npm test`. Report any failure you leave behind.

---

## 2. Directory map: where new code goes

```
src/
  main.tsx              Entry. Imports index.css, which loads the files in styles/ into the low `legacy` layer, then Tailwind
  App.tsx               Provider stack + all <Route>s (protected routes wrap <AppShell>)
  components/
    ui/                 Low-level primitives (shadcn, base-ui). Shared by everything.
    common/             Cross-module domain widgets (badges, chips, relative time, notes)
    AppShell.tsx        Sidebar, header, site picker, theme toggle, global search, <main>
    <module>/           Module components: assets/, asset-maps/, cases/, events/, evidence/,
                        live/, map/, overview/, risk/
  features/<name>/      Self-contained features (assets, deterrent, eventRisk, manualEvents, mapInfo, predictive,
                        preventive, sites, tags, threats): types, config, adapter, hooks, UI
  pages/                One file per route. Composes module components and owns page state.
  contexts/             React Context stores per domain (App, UiMode, Toast, Events, Cases, Assets, Overview, LiveStream)
  data/                 Mock fixtures + pure selector functions (filter/sort/KPI/URL-state/CSV)
  adapters/             View-model adapters (event detail)
  lib/                  Pure utilities: dateTime, permissions, geo, selection, caseGates…
  hooks/                Reusable hooks (useUiMode, useEventDetail, useEventEvidence)
  config/               navigation.ts (sidebar/breadcrumb source), slaPolicy.ts
  types/                Domain types per module (assets, devices, cases, eventDetail, live, risk)
  preview/              Dev-only preview labs + fixtures (must never ship in production)
  stores/               Small non-React stores (eventEvidenceStore)
  styles/               Design tokens and legacy component CSS
  test/                 *.test.ts (node:test)
scripts/                Playwright/Chrome verification + token-guard scripts
qa/                     Screenshot evidence from verification scripts
```

Placement rules:

- A new **route** gets a `pages/<Name>.tsx` (default export), a `<Route>` in `App.tsx` wrapped in
  `<ProtectedRoute>`, and an entry in `config/navigation.ts` if it appears in the sidebar.
  Unbuilt routes fall through to `PlannedPage`.
- Components for **one module** go in `components/<module>/`. Use `detail/`, `dialogs/` and
  `tabs/` subfolders the same way existing modules do.
- A component used by **two or more modules** goes in `components/common/`.
- A **new self-contained feature** with its own data layer follows the `features/tags/` layout
  (§4.4).
- **Pure logic**, such as filtering, sorting, KPI counts, URL parsing and validation, goes in
  `data/*Selectors.ts` or `lib/`, not in components. That is where tests can reach it.
- **Types** go in `types/<module>.ts`, or in `features/<name>/types.ts`.

---

## 3. Code conventions

- **Components**: named exports, either `export const Foo: React.FC<FooProps> = (…) => {}` with an
  `export interface FooProps` (most of the codebase), or `export function Foo(…)` (newer feature
  code). Pages use `export default function PageName()`. Only `LiveViewPage` uses a
  named export.
- **Props**: callbacks are `onX` (`onOpenChange`, `onSelectKpi`, `onRetry`). Dialogs are
  controlled with `open` + `onOpenChange(next)` and receive the target entity, for example
  `pole: PoleWithRelations | null`.
- **Doc comment**: put a short `/** … */` above each exported component or function to say what
  it does and any spec rule it enforces.
- **Imports**: use the `@/…` alias in UI code. Import `cn` from `@/lib/utils` (re-exported from the
  `cn` package; some `ui/*` files import `"cn"` directly, which is the same thing). Write type
  imports as `import type { … }` (required by `verbatimModuleSyntax`).
- **Modules reached by tests** (`data/`, `lib/`, `adapters/`, `features/*/*.ts`, `types/`) must
  use **relative runtime imports with the `.ts` extension**, for example
  `import { x } from '../lib/geo.ts'`. Node's test runner does not know the `@/` alias. Type-only
  `@/` imports are erased and therefore tolerated.
- **No `any`** in new code. Existing `any` in older files is legacy.
- **State**: use local `useState` for UI state and Context for domain data. List pages keep
  filters, sort, page and selection in the URL through `parse*UrlState` / `build*SearchParams`
  selectors (see `data/poleSelectors.ts`), with `setSearchParams(params, { replace: true })`.
- **Persistence**: use `localStorage`/`sessionStorage` with `falcon_*` (or `ds_*`) keys. Preview
  and reviewer overrides go in `sessionStorage` only.
- **Time**: get "now" from `getServerNow()` (`lib/dateTime.ts`), not `new Date()`, in domain logic.
  Show absolute times in MYT with `formatAbsoluteMYT` and relative times with `<RelativeTime>`.
- **IDs**: render entity identifiers verbatim in `font-mono`. Use `formatId()` only for legacy
  `AST_`/`CBL_` IDs.
- **Mutations**: context methods are `async` and return `{ ok: boolean; error?: string; … }`. The
  caller shows a toast on success and an inline `role="alert"` message (or an error toast) on
  failure.
- **Permissions**: never hard-code a role check in a component (§4.3).
- **Hooks**: follow the rules of hooks (lint error). Add `// eslint-disable-next-line
  react-hooks/exhaustive-deps` only for intentional mount-only effects.

---

## 4. Architecture patterns

### 4.1 Provider stack (`App.tsx`)

`ToastProvider` (in main.tsx) → `AppProvider` → `UiModeProvider` → `OverviewProvider` →
`EventsProvider` → `CasesProvider` → `AssetsProvider` → `LiveStreamProvider` → `TooltipProvider`
→ `Routes`.

| Hook | Provides |
| --- | --- |
| `useAppContext()` | `accountLabel` (role source), `selectedSite`, `previewDataMode` |
| `useUiMode()` (`@/hooks/useUiMode`) | `isTablet`, `isDesktop`, `orientation`, `viewportWidth`, preview frame |
| `useToast()` | `addToast(type, message, title?, { action? })`, type is `success`, `info`, `warning` or `error` |
| `useEvents()` / `useCases()` / `useAssets()` / `useOverview()` / `useLiveStream()` | Domain data, `isLoading`, `errorMessage`, `permissions`, `capabilities`, mutations |

Do not add a new top-level provider for one page. Keep page-local state in the page, or create a
feature store (§4.4).

### 4.2 Data flow

`data/<entity>.ts` (fixtures) → `contexts/*Context.tsx` (state + async mutations with simulated
latency) → `data/<entity>Selectors.ts` (pure derive/filter/sort/KPI/CSV) → `pages/*` (page state +
URL sync) → `components/<module>/*` (presentational, props-driven).

### 4.3 Permissions and backend capabilities

- Get the role with `getRoleFromAccountLabel(accountLabel)` (`lib/permissions.ts`). Roles are
  `Admin`, `System`, `Operator`, `Field` and `Viewer`.
- Each module has a `get<Module>Permissions(role, capabilities)` function that returns `canX`
  booleans plus a `xDisabledReason` string. **Add new actions there.** Do not inline role checks.
- `BackendCapabilities` flags say whether an endpoint exists. When an endpoint is missing, the
  reason reads `'Not available yet. <what the user cannot do>'` in plain words, without the endpoint name.
- A disabled action **always explains why**. Wrap the disabled `Button` in a `<span
  className="inline-flex">` inside a `Tooltip`, because disabled buttons don't fire pointer
  events:

```tsx
<Tooltip>
  <TooltipTrigger render={<span className="inline-flex"><Button size="sm" disabled>…</Button></span>} />
  <TooltipContent className="text-xs">{permissions.registerDisabledReason || 'Not available yet'}</TooltipContent>
</Tooltip>
```

### 4.4 Feature module layout (newest pattern: `src/features/tags/`, see its README)

| File | Role |
| --- | --- |
| `types.ts` | Entity types and the `XxxApi` interface. Writes return `Promise` so the UI can show saving states |
| `config.ts` | `*_CFG` object with every rule value, plus the exact user facing messages |
| `rules.ts` | Pure rules and selectors (validation, permissions, derived counts). No React, testable |
| `seed.ts`, `storage.ts` | Seed data on existing ids, and the single JSON document (schema version, cross tab sync) |
| `localAdapter.ts` | Local implementation: atomic writes, latency, failure injection, role checks |
| `readOnly.ts` | Adapter used in production while no service exists |
| `store.ts` / `hooks.ts` | The single exported API instance and `useSyncExternalStore` hooks. **UI reads through hooks and writes through the API, never through storage** |
| `*.tsx` | Feature UI components (subfolders per surface, for example `event/` and `management/`) |

Gate prototype implementations behind `import.meta.env.DEV` (tags are on in development unless
`VITE_TAGS_PREVIEW=false`). In production export a read-only adapter whose writes reject with
`'Not available yet'`, and keep a production-exclusion check (see
`scripts/check_tags_preview_exclusion.mjs`).

### 4.5 Responsive and tablet mode

- Breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1440`.
- `useUiMode().isTablet` switches to touch density. Tablet mode turns on automatically at
  768–1024px, or at up to 1366px with a coarse pointer. `html[data-ui-mode="tablet"]` CSS in
  `styles/components.css` also enforces 44px targets globally.
- Rule: **desktop controls `h-8 px-3 text-xs`, tablet controls `h-11 px-4 text-sm`**. Checkbox hit
  areas are `size-7` on desktop and `size-11` on tablet.
- For portrait tablet and mobile, tables fall back to card lists (`isTablet && orientation ===
  'portrait'`), and KPI strips become horizontal scrollers.
- Dialogs become bottom sheets on tablet. Reuse `TagDialogContent`, or apply the same switch:
  `SheetContent side="bottom"` when `isTablet`, `DialogContent` otherwise.

---

## 5. Style guide (how the UI is actually built)

**The app is built with Tailwind utility classes mapped to CSS-variable tokens.** Write new UI with Tailwind
semantic classes. The older underscore classes (`field`, `input`, `toast`, `text_sm`) remain only where they
are already used (toast markup, SignIn, SignUp, `EmptyState`). Do not add new uses.

### 5.1 Themes

- Dark is the default. `index.html` sets `theme_dark dark` + `data-theme` on `<html>` from
  `?theme=` or `localStorage.ds_theme`. AppShell toggles it.
- Tokens switch automatically. **Do not write `dark:` variants in new code.** Use a semantic token
  that already adapts. Existing `dark:` usage in older badges is legacy.
- Dark surfaces use a 13-step neutral ladder (`--neutral-void` … `--neutral-paper`) defined in
  `src/styles/primitives.css`.

### 5.2 Color tokens (Tailwind classes)

Colours have two layers, the same as the Figma variables: **primitives** (`src/styles/primitives.css`,
never used in a component) and **semantic tokens** (`src/index.css`, one value per theme, each one a
primitive). The shared list is `docs/design-system/tokens.json`, and `test/design_tokens.test.ts`
fails when the list and the CSS differ. Change the list and the CSS together.

Figma side (page `UI Style Guide`): collections `Primitives`, `Color Mode` (Dark, Light), `Spacing` and
`Typography`, with text styles named by size (`Body 1/16 Semibold`, `Mono/16 Mono Semibold`). Ids are in
`docs/design-system/figma-map.json`. **Every screen put into Figma must use them**: bind by id when you
build a screen, and run `docs/design-system/figma-bind.js` on an imported one, then fix what it lists
as unmatched. To change or add a token, follow §0.

| Purpose | Use |
| --- | --- |
| Page background | `bg-background` (AppShell already sets it) |
| Card / panel surface | `bg-card` + `border border-border` |
| Elevated (popover, menu, sheet) | `bg-popover` (primitives already apply it) |
| Subtle fill / hover / inset | `bg-muted`, `hover:bg-muted`, also for row hover in tables |
| Selected tab in a segmented control | `bg-segment-active` on a `bg-muted` track |
| Active underline tab | `border-ring` |
| Form field border | `border-input`, never `border-border` |
| Primary text | `text-foreground` |
| Secondary / label / caption | `text-muted-foreground` |
| Borders and dividers | `border-border`, `divide-border`; stronger: `border-border-strong` |
| Text link | `text-link hover:text-link-hover`. Never purple |
| Brand / primary action / active | `bg-primary text-primary-foreground`. `text-primary` is a known gap, see §0 |
| Destructive | `text-destructive`, `bg-status-offline-tint border-status-offline-border` (error banner), `Button variant="destructive"` |
| Device/connectivity status | `text-status-{online,offline,stale,warning,info}`, `bg-status-*-tint`, `border-status-*-border` |
| Severity | `text-severity-{critical,high,medium,low}`, `bg-severity-*-tint` |
| Focus | `focus-visible:ring-1 focus-visible:ring-primary`, or the primitive's built-in ring |

Status pills follow this formula: `bg-status-X-tint text-status-X border border-status-X-border`.
KPI "active" cells use `bg-status-X-tint ring-1 ring-inset ring-status-X-border`.

### 5.3 Typography

- Fonts: Inter (`font-sans`) and Geist Mono (`font-mono`), both static. Use `font-mono` for IDs, coordinates, counts, timestamps and
  versions. Add `tabular-nums` to numbers that change or line up in columns.
- **Size scale for new code: `text-2xl` (24px, page title), `text-sm` (14px, card/section titles,
  dialog body on tablet), `text-xs` (12px, default dense body: tables, buttons, labels, forms).**
  The guarded modules (Live View, Tags) fail tests on anything else.
- Older modules also use `text-[11px]` (captions, `dt` labels) and `text-[10px]` (count pills). Do
  not add these to guarded modules. Avoid them in new modules too.
- `type-{size}` (`type-64` to `type-8`) sets size and line height from the Figma text style of the
  same number. Don't write `text-16`: `cn()` reads it as a colour.
- Weights: `font-semibold` for titles, labels and active states; `font-medium` for controls; `font-bold`
  only for KPI numbers and count badges.
- Page title: `text-2xl font-semibold tracking-tight text-foreground`. Section/card title:
  `text-sm font-semibold text-foreground`.
- Use sentence case for every label, title and button ("Register pole", "Save changes"). Do not use
  Title Case. Uppercase is reserved for table headers (`uppercase tracking-wider`) and sidebar
  section labels.

### 5.4 Spacing, radius, elevation

- Spacing: Tailwind's 4px scale. Common values: `gap-1.5/2/3`, `p-3/4/5`, `space-y-4/5`, `mb-4`
  between page blocks.
- Radius: `rounded-xl` for cards, panels, tables and KPI strips. `rounded-lg` for inputs,
  segmented controls and banners. `rounded-md` for small controls and chips. `rounded-[6px]` for
  status/priority pills. `rounded-full` for count badges and the bulk action bar. Tailwind
  `rounded-lg`/`rounded-md` map to `--radius-panel` (8px) and `--radius-control` (6px).
- Elevation: feature code uses only `shadow-xs`. Overlays (dialog, sheet, popover) take their
  shadow from the primitive. Only floating bars (the bulk action bar) use `shadow-2xl`.

### 5.5 Style contract (forbidden in new code; enforced everywhere by `test/style_guard.test.ts`, and more strictly by `test/tags_style.test.ts` (recursive over `features/tags`) and `scripts/check-live-view-tokens.js`)

- ❌ Hex colors (`#1d4ed8`) and arbitrary color classes (`bg-[#…]`, `text-[#…]`, `border-[…]`).
  Use tokens. If a token is missing, add it to `src/index.css` (`:root` **and** `.dark`) and its
  `@theme` block (§0).
- ❌ `backdrop-blur*` (glass effects).
- ❌ `shadow-sm|md|lg|xl|2xl` in feature components (see §5.4).
- ❌ Opacity on any token class: `bg-card/50`, `bg-primary/10`, `border-border/60`. It renders, but the colour is not in Figma. Use a `-tint` token.
- ❌ Font sizes outside the scale (`text-base`, `text-lg`, `text-xl`, `text-[13px]`…).
- ❌ The `ExternalLink` icon on in-app navigation. Use `ChevronRight` or a plain link.
- ❌ Invented wording that the spec doesn't use (for example "Standby", "Camera fleet"). Reuse the
  domain vocabulary already in the code.

Some older files (`StatusBadge`, `PriorityBadge`, `CaseStatusBadge`, `DeviceChip`) still contain
hex or `dark:` colors. Treat them as legacy. **Use these components, but don't copy their color
code.**

### 5.6 Icons

`lucide-react` only. Sizes: `size-3` in pills and chips, `size-3.5` in desktop buttons and inputs,
`size-4` in card headers, dialogs and tablet buttons, `size-5` in empty states. Add `shrink-0`
inside flex rows. Newer code uses `strokeWidth={1.5}` on small icons. Icon-only buttons need
`aria-label`.

### 5.7 Motion and print

Page roots may use `animate-in fade-in duration-200`. Floating bars use `animate-in fade-in
slide-in-from-bottom-4`. `prefers-reduced-motion` is handled globally. Print: elements with
`print-hidden` are hidden.

---

## 6. Reuse first: the decision rule

Before you create a component, follow these steps in order:

1. **Search** this catalog (§7) and the code (`grep -r "export const .*Badge" src/components`).
2. **Reuse as is** if the existing component covers the need. Restyle it only through its
   `className` prop. Don't fork it.
3. **Extend** it if a small, **backward-compatible** change makes it fit. Add an optional prop with
   a default that keeps current behaviour, for example `size?: 'sm' | 'default'`, `showIcon?:
   boolean`, or `variant`. Every existing call site must still render the same. Prefer adding a
   `cva` variant over adding conditionals.
4. **Create** a new component only when the existing one would need **major changes**: a different
   responsibility, breaking prop or behaviour changes for current consumers, or so many
   conditional branches that the original becomes hard to read. When you create one:
   - Compose it from `components/ui/*` primitives and the tokens in §5. Don't add a new primitive
     library.
   - Put it in the right folder (§2): `common/` if two or more modules will use it.
   - Copy the markup and classes of the closest reference implementation (§8) so it looks native.
   - **Add it to §7 of this file** in the same change.
5. **Never** add a parallel version of a primitive (a second Button, Dialog or Tooltip), and never
   restyle `components/ui/*` in a way that changes existing screens. If a primitive really lacks
   something, add a `cva` variant or size.

Per-module look-alikes (`PolesKpiStrip`, `CaseKpiStrip`, `DevicesKpiStrip`; `PolesToolbar`,
`CaseQueueToolbar`; `*BulkActionBar`; `*PageHeader`) are **module-specific**. Don't import one
module's version into another. For a new module, build its version from the Poles reference
markup (§8). If you would otherwise build the same generic piece a second time, extract it to
`common/` instead, without changing the existing modules' output.

---

## 7. Component catalog

### 7.1 Primitives: `src/components/ui/` (import from `@/components/ui/<file>`)

| Component | Base | Notes |
| --- | --- | --- |
| `Button`, `buttonVariants` | base-ui | Variants `default` (primary), `secondary`, `outline`, `tertiary`, `ghost`, `flat`, `destructive`, `link`. Sizes `default`, `sm`, `lg`, `xl`, `icon`, `icon-sm`, `icon-lg`. Dense pages override the height with `className="h-8 px-3 text-xs gap-1.5"`, or `h-11 px-4 text-sm` on tablet. **Most used primitive.** |
| `Badge` | base-ui `useRender` | Variants `default`, `secondary`, `destructive`, `outline`, `ghost`, `link`. Tags use `variant="outline"`. |
| `Dialog*` (`Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogClose`) | base-ui | `DialogContent` props `showCloseButton`, `flatOverlay`, `finalFocus`. Default width is `sm:max-w-sm`, so pass `sm:max-w-lg` and similar. |
| `Sheet*` | base-ui Dialog | `side`: `right` (default, 420px), `left`, `top`, `bottom`. Used for history drawers, filters on tablet, and bottom sheets. |
| `Popover*` | base-ui | `PopoverContent` props `align`, `side`, `sideOffset`. Default width `w-72`. |
| `Tooltip`, `TooltipTrigger`, `TooltipContent`, `TooltipProvider` | base-ui | The provider is already in `App.tsx`. `TooltipContent arrow={false}` for a popover-styled label (sidebar rail). |
| `DropdownMenu*` (Item, CheckboxItem, RadioGroup/Item, Sub, Label, Separator, Shortcut) | base-ui Menu | Row actions, view menus, sort menus. |
| `Tabs`, `TabsList` (`variant`: `default` or `line`), `TabsTrigger`, `TabsContent` | base-ui | Many pages hand-roll `role="tablist"` buttons instead (§8). Either is fine; match the module. |
| `Command*` | cmdk | Command palette and searchable lists (`GlobalSearchCommand`). |
| `Checkbox` | base-ui | `checked`, `indeterminate`, `onCheckedChange(checked: boolean)`. Style states with `data-checked:` / `data-indeterminate:`. |
| `Select*` | base-ui | Pass `items` (`{ value, label }[]`) to `Select`, or the trigger shows the raw value. `onValueChange` can send `null`. Native `<select>` is acceptable in dense footers (rows per page). |
| `ChartContainer`, `ChartTooltip`, `ChartConfig` (`chart.tsx`) | shadcn + recharts | Frame of a Recharts chart. Colours are tokens written as `var(--primary)` or `var(--category-amber)` (the `--color-*` names are not emitted), set per series in `ChartConfig` and read as `var(--color-<key>)`. |
| `Switch`, `Collapsible*`, `Skeleton` | base-ui / plain | An open collapsible trigger has `data-panel-open` (`group-data-panel-open:rotate-180`). `Skeleton` = `animate-pulse rounded-md bg-muted/60`. |

**base-ui composition uses the `render` prop, not `asChild`:**

```tsx
<PopoverTrigger render={<Button variant="outline" size="sm" />}>Columns</PopoverTrigger>
<TooltipTrigger render={<span className="inline-flex">…</span>} />
```

There are no Radix primitives left, so `asChild` works nowhere. Do not add `@radix-ui/*` back.

### 7.2 Shared domain components: `src/components/common/`

| Component | Use for |
| --- | --- |
| `StatusBadge` (`status`, `label?`, `size?: 'sm' \| 'default'`, `showIcon?`, `tone?: 'neutral'`) | Every event, device, lifecycle or generic status pill (new, acknowledged, in case, dismissed, resolved, online, offline, stale, active, inactive, retired, deleted, maintenance, planned, warning, info). |
| `PriorityBadge` (`priority` or `severity`) | Critical, high, medium or low. |
| `CaseStatusBadge` | Case status: open, in progress, in review, closed. |
| `AssetChip` (`assetId`, `type?`) | Linked mono chip. Register assets show their code (or "Deleted asset"); other ids open a pole or cable span. |
| `TabNav` | Underlined module tabs where each tab is a route. A tab with `disabled` and `hint` stays visible but cannot be opened (threat sections not defined yet). |
| `FormFields` (`TextField`, `SelectInput`, `TextAreaField`) | Labelled inputs with inline error, hint and counter. Show errors for changed fields and after submit, never on blur. |
| `DiscardChangesDialog` | "Discard changes?" prompt for dirty forms. |
| `SegmentedRadio` (`options`, `value`, `onChange`, `label` or `labelledBy`) | One choice out of a few in one track, with arrow keys. |
| `ResponsiveDialogContent` | Dialog on desktop, bottom sheet on tablet. `className` widens the desktop dialog. |
| `SaveErrorNotice` | Inline save error with Retry, or Reload on conflict. |
| `PinnedScroll`, `pinProps` | Scroll region for a table with pinned columns (`pinLeft`, `pinRight`). Give the table the class `pin_table`, spread `pinProps(id, pins)` on cells and set `data-row` (`selected`, `active`, `recent`) on rows. Pinned columns need fixed widths. |
| `SearchSelect` | Searchable single choice field for long lists (events, rollers). `compact` gives the toolbar size of `CardSelect`, label read out only (state and exchange). |
| `RecordHeader` | Head of a record or form page: breadcrumb, title, badges and actions. Sets the browser tab name. |
| `TableParts` | `SortHeader`, `PlainHeader`, `TablePagination` (`summary` gives "N records, Page 1 of N", `range` gives "Showing 1–25 of N"), loading, error and empty states. |
| `EmptyState` (`icon`, `title`, `description`, `action`) | Centred empty or no results state. |
| `AccessDenied`, `PrototypeNotice` | No permission page and the "saved in this browser" chip. |
| `DeviceChip` (`deviceId`, `status?`, `showDot?`) | Linked mono chip with a status dot and vendor-conflict or unregistered markers. |
| `RelativeTime` (`date`, `now?`, `showTooltip?`) | "5m ago" with an absolute MYT tooltip and a future-date "Clock mismatch" warning. |
| `AssigneeCell` | Assignee avatar(s) with initials, plus an optional quick-assign action. |
| `InlineNote` (`variant: 'info' \| 'neutral'`, `title?`, `compact?`) | Inline callouts, disclaimers and policy notes. |
| `SearchField` (`label`, `value`, `onChange`, `placeholder`) | Search box of a card or table, with clear button and Escape. |
| `CardSelect` (`label`, `value`, `onChange`, `options`) | Compact dropdown in a card header or table toolbar: what a chart shows, or which rows a table keeps. |
| `DateRangeCalendar` | Two month calendar for a date range (logic in `lib/calendar.ts`). |
| `PreviewFrameModal` | Tablet preview iframe (mounted once in App). |
| `Bento` (`BentoCard`, `MetricStrip`, `StatTile`, `IconTile`, `Sparkbars`, `InfoTip`, `Details`, `SourceNote`, `BentoHeading`, `MeterRow`) | The bento card of the threat and Predictive pages: a tray (`bg-muted`, radius 12, 6 px inset) holding the header (bordered icon tile, title, info tip, action) and the source line, around a panel (`bg-card`, radius 6, concentric) with the content; tiles inside the panel are `bg-muted`. A hand-built tray uses `BENTO_SHELL`, `BENTO_HEAD`, `BENTO_PANEL` and `BENTO_FOOT`, never its own classes. Never give a tray the page colour (`bg-background`). See `docs/design-audit/bento_surfaces_audit.md`; `flush` for tables and lists. `MetricStrip` is KPI cells with caption, delta and sparkbars in one card, a cell with `to` is a link; space sets the cells apart, not lines. `InfoTip` and `Details` hold long explanations (popover, accordion) so cards stay short. |
| `RiskAssessmentCard`, `RiskBadgeWithAi` | Risk assessment card of an event (SCRUM 438): level badge, confidence, summary, probability bar, model details, error states and the acknowledge note, read only. Used on the event page and the case page. `RiskBadgeWithAi` is the title badge, for example "Low (AI: High)". |

### 7.4 Module components worth reusing across modules

| Component | Path | Use for |
| --- | --- | --- |
| `GlobalSearchCommand` | `components/GlobalSearchCommand.tsx` | Global ⌘K search. |
| `Logo` | `components/Logo.tsx` | Brand mark (`markOnly`). `mono` draws it in the text colour. |
| `pageTitle` | `config/pageTitle.ts` | The page name in the header: the sidebar item on lists, the code on record pages. The site picker hides on record pages. Add a rule here for a new record route. |
| `EvidenceViewer` | `components/evidence/` | Snapshot/clip evidence player with the clip state machine. |
| `LightboxModal` | `components/events/dialogs/` | Full-screen image frames. |
| `KeyboardShortcutsDialog` | `components/events/dialogs/` | Shortcut cheat sheet. |
| `AssignPopover`, `CANONICAL_ASSIGNEES` | `components/cases/` | Choosing an assignee or team. |
| `CaseWorkflowTracker`, `CaseTabStateChip` | `components/cases/detail/` | Step tracker and tab completion chips. |
| `RiskConfidenceMeter` | `components/risk/` | Three-pill confidence meter. |
| `RiskProbabilityBar` | `components/events/detail/` | Stacked low/medium/high probability bar. |
| `DeviceConnectivityBadge`, `DeviceLifecycleBadge`, `DeviceTypeBadge`, `DeviceConfigBadge`, `VendorMatchBadge` | `components/assets/devices/DeviceStateBadge.tsx` | Device-specific pills. |
| `AssetMapTypeIcon`, `renderPointAssetGlyph` | `components/asset-maps/` | Asset type glyphs. |
| `AssetsModuleTabs` | `components/assets/` | Poles / Cable spans / Devices module switcher. |
| `MapPopupShell` | `components/overview/popups/` | Map popup frame (type chip, id, footer actions, drawer mode). |
| `readImageryCategoryColour`, `readImageryToken` | `features/assets/palette.ts` | Colours of lines and areas drawn on satellite imagery, which is dark in both themes. |
| `OverviewGisMap` | `components/overview/` | The network map with event markers. Optional `overlay` (areas, lines, dots, rings), `initialView` and `fitTo`. Markers come from `buildOverviewMarkers` (`data/overviewMarkers.ts`): "!" is an event in the colour of its priority (slate when not rated), "D" a device in the colour of its connection. A camera with events shows its most urgent one. |
| `useOverviewEvents`, `data/overviewEvents.ts` | `components/overview/` | The events of the Overview, from the live store, newest first and limited to what the role may see. The map, `NeedsAttentionPanel` and the counts read the same list. Active now shows what is not acknowledged, History the picked dates (pure rules in `overviewEvents.ts`). |
| `MapLayersToolbar`, `FloatingIconStack`, `NetworkSummaryRow`, `TimeBar` | `components/overview/` | The frame of the Overview the owner chose (Dec 2026): counts on top, the icon toolbar with the legend, layers, map information and map controls at the bottom left, the panel icons at the right, and Active now or History at the foot. Keep it; a new layer is an icon in `MapLayersToolbar`. |
| `ASSET_LAYERS`, `CABLE_LAYERS` | `components/overview/networkLayers.ts` | Name, colour and count of every network layer. Read them from here in maps, menus and legends. |
| `PanelHeader`, `PopupField`, `NetworkPopupContent` | `components/overview/panels/`, `popups/` | Overview side panel header, popup fields, and the popup of an asset or cable. |
| `initMapLibre`, `mapConfig`, `mapSprites` | `components/map/` | **Always** use these to create MapLibre maps. |
| `MapCanvas` | `components/MapCanvas.tsx` | Illustrated SVG map with markers and layers. |
| `CameraSwitcherCombobox` | `live/` | Reference implementation for a searchable switcher combobox. |

### 7.5 Tags feature: `src/features/tags/` (events only)

Tags exist for events only (TFV 333, TFV 334). There are no tags on assets, cables or devices.
Hooks (`hooks.ts`): `useTags`, `useTagUsage`, `useEventTags`, `useTagAudit`, `useCan(permission)`,
`useTagSession`, `useTagsLoad`. Writes go through `tagsApi` (`store.ts`).

| Component | Use for |
| --- | --- |
| `TagChip` | **The only tag chip.** Details popover, optional remove and saving state. |
| `TagCell` (`EventTagCell`) | The only Tags table cell: fixed width, two chips plus "+N", popover with all tags. |
| `TagStatusBadge`, `TagUsageButton` | Tag status pill; events count that opens the events dialog. |
| `TagEventsDialog`, `openTagEvents` | The events of one tag, mounted once by `AppShell`. Open it, never build another event list dialog. |
| `TagPicker` | Event tag picking. Built on `TagCombobox`, the reference keyboard combobox. |
| `TagFilter`, `TagFilterPanel`, `UnknownTagsNotice` | Event inbox Tags filter (popover or inline) and the notice for unknown ids in a link. |
| `TagDialogContent` | **Responsive dialog wrapper**: dialog on desktop, bottom sheet on tablet. Reuse for any dialog that must work on tablet. |
| `SaveErrorNotice` | Inline save error with Retry, or Reload on conflict. |
| `PreviewNotice` | "Prototype: saved in this browser" chip. Show it wherever tag data is written. |
| `EventTagHistoryCard` (`event/`) | Who added or removed the tags of an event. |
| `TagRelativeTime` | `RelativeTime` that ticks every minute. |
| `EventTagsCard`, `EventTagSummary` (`event/`) | Event Tags field; compact chips plus "+N" for rows. |
| `management/TableParts` | Sort header, pagination footer, table loading, error and empty states. Reuse for new admin tables. |

### 7.4b Event data (E1, E2)

`data/stagingAnimalEvents.ts` holds the staging snapshot of 17 Dec 2026 (490 Animal and rodent events and the
events of GS6306385). `events` is that snapshot (`STAGING_EVENTS`) followed by the older seed
(`SEED_EVENTS_LIST`). A camera event always stands at its camera (`CAMERA_PLACES` in `data/eventSeed.ts`); only a manual
event has a place of its own. The Overview network (2,597 assets, 5,542 cables) is built in `data/overviewNetwork.ts`.

`data/eventSeed.ts` builds the 309 event seed (demo or staging profile, `data/eventsConfig.ts`). `data/eventAiRules.ts` has `riskLevelOf`, `aiRecordOf` and `aiSectionModel`. Inbox filters and counts live in `data/eventSelectors.ts` (`parseInboxUrlState`, `getInboxCounts`, `effectiveRiskKey`). Checks: `data/eventChecks.ts` (E1 to E11) and `data/eventDetailChecks.ts` (D1 to D18), run from `components/events/EventsTools.tsx` in Prototype tools. `EMPTY_VALUE` (`lib/utils.ts`) is the empty placeholder.

### 7.4c Threats: `src/features/threats/` (TFV 357, Dec 2026 structure)

Every device, event and case has exactly one `threatId` (`animal`, `construction`, `theft`): camera events
copy it from their device, manual events from their first tag, cases from their source event. A threat
page has sections and pages from `THREAT_STRUCTURE` (`config.ts`); routes are `/threats/:threat/:section/:page`.
Permissions are by threat and by function (`canThreat`, `canOpenPage`, `visibleThreats` in `rules.ts`).
Read records by the threat on the record (`eventsOfThreat`), never by a UI filter alone.

| Component | Use for |
| --- | --- |
| `ThreatChip`, `ThreatIcon` | The threat of a record, and the one icon per threat. |
| `ThreatPageHeader` | Threat page header: full breadcrumb (threat, section, page, each a link back), name, description and the "At a glance" metrics strip (left out on Animal and rodent, which has Needs action). |
| `TodayPage`, `workItems`, `countWork`, `plannedWork`, `workPlaces` (`today.ts`), `useTodayWork` | Needs action, the first page of Animal and rodent (`/threats/animal`), made to monitor from. The counts per kind filter the page (`?kind=`), the map shows where the work is (records at one spot share a circle, coloured by the most urgent), and the list beside it holds the records with reason, wait and a map button. Under them: Planned field visits (installations, inspections and roller observations of the next 14 days, never what is late, each with its kind so nobody takes it for an event), the camera, reports from people, and the forecast by area. Counts, list and map are made from the same `WorkItem` records, so they agree. Rows have space and a hover fill between them, no lines. A new kind of waiting work is an entry in `WORK_KINDS` and its records in `workItems`. |
| `StickyTabs`, `NeedsActionLink` (`StickyTabs.tsx`) | The tabs of Animal and rodent, always in view. At the top the page tabs stand 16 px under the line of the section tabs. Both rows stay in place while the content scrolls, each closed by a full width line, so the page tabs never blend into the content. Their height is in `stickyTabsLayout.ts`. Needs action is a list of work from all sections, so its link stands at the right end of the row with its count in the colour of the most urgent work, never between the section tabs. |
| `ThreatPageBar`, `ThreatPageTitle` | First row of every threat page: page title (from the `ThreatPageTitle` context), description and live meta on the left, page actions on the right. A link that leaves a section passes `CameFrom` router state, and the bar then starts with "Back to X". |
| `ThreatPageSteps` | Previous and next page cards at the foot of a threat page, across sections. Not on Animal and rodent: its two tab rows are sticky, and anything else that sticks or scrolls into view there starts below `var(--sticky-tabs)`. |
| `ThreatEmptyState` | Empty or locked page. |
| `HistoryPage`, `HotspotsPage`, `LiveCameraPage`, `DeterrentMethodsPage` | Threat pages. A place name in a Hotspots table selects it on the map of the same page; only "Open in Overview" leaves it. |
| `CameraCard`, `cameras.ts` | One camera: latest snapshot, connection, latest event, Watch live and its events. Used on Live camera, Needs action and the effectiveness page. `latestByCamera`, `cameraEventsSince` and `placeOfCamera` are its pure rules. |
| `TableCard`, `TableHeadRow`, `CODE_LINK`, `usePage` (`tabs/`) | Table frame of the threat pages (pass `title` and `icon` for the bento frame), the head row with column info tips, the record code link, and paging. Lines stand between table rows only: the head has a fill, and a toolbar, search or notice above it has space. `TableScroll` shows the line of the pinned action column only while columns pass under it. |
| `RowMenu` (`tabs/TableCard`) | The three dot menu of a row with two or more actions. A row with one action keeps a visible `RowAction` or `ActionButton`. A disabled item says why under its label. |
| `usesCases` (`rules.ts`), `eventListOrigin` (`eventOrigin.ts`) | Animal events have no cases, so hide case actions with `usesCases`. `eventListOrigin` gives the list an event was opened from, for breadcrumbs and Back. |
| `useTableView`, `TableToolbar`, `NoMatchRow`, `ActionCell`, `RowAction` (`tabs/`) | Search, sort and paging of a threat table in one hook (rules in `tableRules.ts`), the row above the table, the "no match" row, and the row actions as visible buttons in a pinned column. Every threat table has a visible action, never hover alone. |
| `HistoryPage`, `history/explore/` (`MeasureMenu`, `FieldMenu`, `YearPicker`, `FilterPanel`, `FilterChips`, `NarrowedNote` in `QuestionControls.tsx`; `PlacePicker`, `PeriodPicker`, `SavedViewsMenu` in `ScopeControls.tsx`) | History and patterns, read top down: scope (where, when, filters), one finding with All findings and Show in charts, the question card (measure, Group by, Compare by a field, picked years or the place one level up as a labelled baseline, chart Auto, Line or Bars, and Reset chart, which keeps the scope), When faults start (`FaultTimes`), Week at a glance and the ranked table to DP. `HISTORY_SHOWS` (`query.ts`) hides saved views and the Rain that day column until they are needed; the code stays. The question is `ExploreQuery` (`model.ts`): fields are `FIELDS`, `blocked` and `rateBlocked` say why a choice is off. Place, period and filters live in the address (`query.ts`: `parseHistory`, `historyParams`), every count comes from one list of tickets (`aggregate.ts`: `historyTickets`), sample rain and asset-hours (`weather.ts`), the date range read from the tickets (`range.ts`), saved views (`savedViews.ts`). Rain is matched on the hour of the fault or the whole day (`rainWindow`), unknown weather kept apart. "My view" is the view from before exploring (Show in charts, a drill), kept through later changes, a reload and the trip to Hotspots and back, until Return to my view or a saved view (brief: "even after further exploration"). Repair and impact fields are dealt from TM's value lists until the import. |
| `FaultTimes` (`history/explore/FaultTimes.tsx`), `exploreHours` | When faults start: the four parts of the day, one bar per hour, and the tickets behind the pick with their own time. An hour is always written as a whole range ("09:00 to 09:59"), so a fault at 09:03 has one clear place; `startLabel` shows the exact minute as soon as the import gives it (`minute` of a ticket). |
| `TimeChart`, `CategoryBars`, `SeriesLegend`, `WeekHourHeatmap` (`history/explore/Charts.tsx`) | Clickable charts of History, two forms only: time (month, quarter, day, time of day) is a `TimeChart` line, or columns when picked; any other field is `CategoryBars`, horizontal and biggest first (ordered bands keep their order). One line or bar per compared value; over 8 values the 7 with the most tickets get colours and `OTHER` adds up the rest, so totals match. Month is never a Compare: it runs along the chart. Rules and reasons: `docs/threats/history_chart_rules.md`. A click selects a group, a series (legend), a day or a 3-hour block (the heatmap shows the value in each cell, with day and block totals), and narrows the other views. |
| `ShowInCharts`, `FindingCard`, `FromHistoryNote`, `RankedTable` (`history/explore/`) | Show in charts (previews what it sets before it changes the view), one finding in the findings panel (tags, sentence, the two figures as bars, where it held). When a pattern warrants a finding: `docs/threats/history_finding_rules.md` (`FINDING_CFG`); the note on Hotspots when it was opened from History, with the way back; the ranked table that drills to records. |
| `EventZoneCard`, `zoneOfPlace` (`eventZone.ts`) | Zone of an event on its detail page (cabinet area, street, fibres). |
| `ActionButton`, `calendarDate` | A threat page action that explains why it is disabled; a calendar date label. |
| `Section` (`tabs/`) | Bento card of the threat pages whose content runs to the panel edge. Use `MetricStrip` for figures. |
| `history/charts.tsx`: `TicketCard`, `axisTicks` | Card and value axis shared with Predictive. |
| `history/summary.ts`, `history/tickets.ts` | TM fault tickets and their labels (`dateLabel`, `hoursLabel`, `median`), pure. |
| `HotspotsMap`, `EventZoneTable`, `FaultTicketTable` (`hotspots/`) | Hotspots map (on `OverviewGisMap` with its `overlay`), and the ranked level tables. |
| `hotspots/zones.ts` (`zoneTables`), `hotspots/geometry.ts` (`hotspotShapes`) | Events per street, cabinet area and street box, and their shapes on the map (pure). |
| `EventInbox` (`pages/Events.tsx`), `CaseQueue` (`pages/Cases.tsx`) | The inbox and case queue; pass `threatId` to scope. |

### 7.4d Preventive work: `src/features/preventive/`

Protection requests of Animal and rodent (Requested, Approved, Completed, or Rejected) and the workflow items
started from events of Theft and vandalism. Approving sets the installation date; saving the installation record
completes the request. Read with `usePreventive()`, write through `preventiveApi` (local adapter in preview, read
only in production). Rules in `rules.ts` (`canTakeAction`, `availableActions`), links in `paths.ts`. The seed holds
the staging records of 17 Dec 2026.

| Component | Use for |
| --- | --- |
| `RequestProgress` | Steps of one request (requested, approved, installed, checked) with the next step and its button. |
| `RequestsPage`, `NewRequestDialog`, `DecisionDialog` | The request list, a new request, and approve or reject. |
| `pages/RequestRecordPage.tsx`, `pages/RecordInstallationPage.tsx` | One request, and the form that records its installation. |
| `SchedulePage` | Installation dates of the approved requests. |
| `WorkflowPage` | The To do, In progress, Done board, with Start workflow. |
| `EventPreventiveCard` | Installation requests or workflow items of one event on the event page, with the action to start one. |
| `StageBadge`, `EventReference`, `PersonLine` | Stage pill, the event a request came from, and a name with its time. |

### 7.4f Rollers: `src/features/deterrent/`

Roller inspections and observations. An observation is one visit after the installation: how long somebody watched, how many animals turned back, how many got across, new damage, a note and a photo.
Effectiveness is worked out from these records only; there is no count from before the installation. Rollers come from the asset register (`useRollers()`); read records
with `useDeterrent()`, write through `deterrentApi`. An inspection goes Requested, Confirmed with a date and a field team (or Returned, Rejected),
Completed; the last completed one gives the roller its condition.

| Component | Use for |
| --- | --- |
| `badges.tsx`, `dialogs.tsx` | Condition, inspection and result pills; the inspection forms, `ObservationDialog` (records one visit and shows its result while typing) and `ObservationDetailDialog`. |
| `PlaceCard` | Map card of a roller or request with the rollers near it. |
| `RollerInventoryPage`, `EffectivenessPage`, `DesignReferencesPage` | Deterrent pages. `RollerInventoryPage` is "Rollers and cables": the one list of what is installed, by roller or by cable (`?view=cables`). The old addresses `cables` and `installations` open it. Both lists open with one question in plain words and figures that filter the table (`?condition=`, `?result=`). |
| `impact.ts`, `impactSamples.ts`, `useImpact()` | Result of a roller, the average of its observations (pure): `summarise`, `impactResult`, `nextObservation` (7, 30 and 90 days), `nearestCamera`. From 70% turned back is Working, from 30% Partly working (`IMPACT_CFG`, to be confirmed by TM); new damage at the latest visit is Not working. Sample observations are marked and leave once a real one exists. |
| `StoppedBar` (`ImpactBars.tsx`), `ObservationTable`, `pages/InstallationImpactPage.tsx` | Share of animals that turned back as a bar; the records behind a result with every detail; the effectiveness page of one roller (`impactPath`): figures, each visit as a column, the nearest camera with live view, the next observation and all records. |
| `design/stl.ts` | Writes a viewer model as an STL file. It is the viewing model, not the final print file, and the page must say so. |
| `pages/RollerRecordPage.tsx` | One roller: details, inspections, observations and place. |
| `design/ModelCanvas` | **The only 3D viewer.** Small WebGL canvas, colours from the tokens, drag, arrow keys and zoom. Do not add a 3D library. |
| `design/mesh.ts`, `design/models.ts` | Mesh builders, and the roller, stopper and pole to house models (pure). |
| `design/AssemblyAnimation`, `design/parts.tsx` | Step by step 3D animation; `DesignHead`, `DesignStage`, `KeyFigures`, `ModelFiles`, cards, rows, sliders and zoom control of the design pages. |

### 7.4e Manual events: `src/features/manualEvents/` (TFV 358)

`EventsContext.createManualEvent` saves a manual event (origin manual, no device, no AI) with its tags and
optional acknowledgement. Rules: `canCreateManualEvent`, `validateManualEvent`, `findPossibleDuplicates`,
`buildManualEvent`. Page: `pages/CreateEvent.tsx` at `/events/new`. The activity is the first 100 characters of the description. `EvidencePicker` (choose or drop a file)
and `ManualEvidenceCard` handle the photo and video. The form is three bento cards (where, what, evidence) with one action bar. `LineMap` takes `onPickPoint` and `onMoveMarker` for a draggable pin.

### 7.4g Predictive: `src/features/predictive/`

How many fault tickets to expect per threat, and where. Full page at `/predictive/:threatId` (sidebar item Predictive),
main figures in the Analysis tab Predictive of each threat. `data.ts` holds the staging figures of 17 Dec 2026 for animal
and construction; a threat without an entry shows `NoPrediction`. `model.ts` is the pure model (Gamma prior, negative
binomial, split by cable) and the URL state; `predictive_staging_parity.test.ts` checks it against staging.

| Component | Use for |
| --- | --- |
| `PredictiveDetail`, `ThreatPredictivePage` | The whole prediction, and the summary inside a threat. |
| `PredictionFigures`, `PlaceItem`, `MonthCard`, `OutcomeNote`, `HorizonSwitch` (`parts.tsx`) | Blocks shared by both. |
| `MonthChart`, `DistributionChart`, `BacktestChart` (`charts.tsx`) | Prediction charts. The five figures are a `MetricStrip` (`PredictionFigures`). |
| `placeShapes` (`shapes.ts`) | Areas and streets on `HotspotsMap`, which takes its own `legend`, `initialView` and no `events`. |

The old Reports module was removed. `/reports` opens Predictive.

### 7.4h Map information: `src/features/mapInfo/`

The six layers under Map information in the Overview Layers panel: weather forecast, weather warnings, tree cover, flood
history, buildings and traffic. One is on at a time (`mapInfoLayer` in `OverviewContext`). `config.ts` holds the
name, legend, colour token, source and credit of each layer; the map and the legend both read the token from there.
`rules.ts` is pure (parsing, matching districts, counting), `api.ts` loads and caches, `useMapInfo` joins it all and
`draw.ts` draws it on `OverviewGisMap` (props `info`, `infoSelectedId`, `onPickInfo`).

| Layer | Data |
| --- | --- |
| Forecast, warnings | Live from MET Malaysia (data.gov.my), coloured on `public/map-data/districts.geojson`. Sample data with a notice and Retry when it does not answer (development and demo builds only) |
| Tree cover | ESA WorldCover map tiles |
| Floods, buildings | `public/map-data/floods.geojson` and `buildings.json`. Built by `scripts/build_map_data.py`, never edited by hand |
| Traffic | Mapbox Traffic with `VITE_MAPBOX_TOKEN`, sample traffic without it |

| Component | Use for |
| --- | --- |
| `MapInfoPanel` | Top left panel: content of the layer, legend, source, loading, error and sample states. |
| `MapInfoPopup` | Popup of a picked district or flooded place, in `MapPopupShell` (`plainId` for a name instead of a code). |
| `usePopupPlacement` (`components/overview/popups/`) | Measures a map popup and places it inside the safe area. |

### 7.4i Field Team mode: `src/features/field/` (Dec 2026)

An Admin views the system as Admin, Operator or Field Team from the account menu (`RoleSwitchMenu`); the
role in use is `accountLabel` of `useAppContext()`, and `actor` keeps the person who signed in for every
history entry. Field lands on `/field`, a mobile first app inside `FieldShell` with five places: Home, Tasks,
Create (+), Map and Activity. Operator keeps the web shell without Administration (`canOpenAdministration`).

What the role may do comes from sysadmin and is listed in `access.ts` (12 of 34). Ask `fieldCan('risk.view')`
before you show something, and leave out what the role cannot use. Needs, flow and decisions:
`docs/field-team/field_team_architecture.md`. Field screens write through the stores that own the records
(preventive, deterrent, assets, manual events, tags) via `useFieldActions`, which queues writes while offline
(`queue.ts`). Rules in `rules.ts`, routes, layouts and moved addresses in `paths.ts`, names of places in
`place.ts`. A field report needs a photo, a video or both. Never show the length of a cable or a distance to it:
the length is not known. All copy is English.

| Component | Use for |
| --- | --- |
| `ImpersonationBanner` (`shell/`) | Banner while viewed as another role, with "Back to Admin". In both shells. |
| `RoleSwitchMenu` (`shell/`) | "View the system as" group of an account menu. Field Team lists one item per team (`FIELD_TEAMS`); the team picked is `viewAsTeam` in the session and `team` of `useSession()`. |
| `FieldShell` (`shell/`) | Frame of every field screen. The layout of a screen comes from `fieldScreen` in `paths.ts`: list, detail, form (own action bar, no bottom bar) or map (edge to edge). Tablet (`md` and up) has a side rail. |
| `CreateSheet`, `CreateOptions` | The menu behind the + button: report, request, record. Lists only what the role may do. |
| `useTaskLists` (`useTaskLists.ts`) | **The only source of the task lists** (today, upcoming, done), what can be done now and what a task waits for. It joins the records, the offline queue and the tasks that could not be done. Rules `taskLists`, `homeSummary`, `sentOfKind`, `checkParts` in `rules.ts`. |
| `NextTask`, `nearby.ts` | The nearest open task after one is finished; distances (`nearestFirst`, `awayText`). |
| `CantDo` | "Can't do this task?" with its reason sheet. Reports live in `blocked.ts` (`useBlockedJobs`, `openBlocked`); the Operator answers in `FieldActivityPanel` with a new date (`rescheduleRequest`, `rescheduleInspection`). |
| `sampleJobs.ts` | Sample jobs of development and the demo build, added to the staging seeds in the stores, never in the seed files. |
| `useDraft`, `draftStore` (`useDraft.ts`, `drafts.ts`) | Keeps an unfinished form. **Every field form with a photo uses it**, never `useState`, so going back or a reload loses nothing. |
| `PhotoTile` (`media.tsx`) | **One photo of a field form**: camera or gallery on a phone, a file on a laptop, and Replace or Remove. |
| `PhotoButton`, `useHasCamera`, `useJobPhoto`, `photoFile` (`media.tsx`) | The button behind a photo, whether the device has a camera, and the photo that shows what a task is about. |
| `FieldActionsProvider`, `useFieldActions` (`actions.tsx`) | Field writes, online or queued, and the queue state. |
| `EvidenceCapture` | Photo and video of a field report, from the camera or the gallery. |
| `LocationPicker`, `RollerPicker`, `CablePicker` | Where it is (phone position, pin or pole), which roller, which cable (nearest chosen, code only). |
| `ActionBar`, `PrimaryLink`, `SecondaryLink`, `SubmitButton`, `SentScreen`, `stillNeeded` (`parts.tsx`) | The one main button of a screen, fixed at the bottom, what is still missing, and the page after sending. Make `ActionBar` a direct child of the page, or it does not stick. |
| `ListRow`, `RowList`, `TaskRow`, `TaskPill`, `SentRow`, `DuePill`, `SentPill`, `AreaLevel` | Rows and pills of the field lists. `stack` on `ListRow` puts a long pill under the text on a narrow row. `state` on `TaskRow` says what a task waits for. |
| `FieldCard`, `FieldGroup`, `ChipGroup`, `ChoiceRow`, `Stepper`, `Facts`, `PlaceCard`, `RequestTracker`, `EmptyNote`, `QueuedNotice` (`parts.tsx`) | Touch blocks of the field screens. `PlaceCard` is a map with the place name and Directions. |
| `FieldActivityPanel` | Overview panel: field tasks running, scheduled and done, tasks that could not be done with their reason and a new date, and the AI risk areas. |
| `SettingsDialogs` (`ChecklistDialog`, `AiSourcesDialog`) | Admin settings of the field app: the inspection checklist template (Roller inventory) and the sources of the AI risk areas (Field activity panel). Stored in `settings.ts`, read with `useFieldSettings`. |
| `pages/FieldProfile.tsx` | Field Profile: account, team to view as (Admin only), what the role may do, way back to Admin, offline queue, theme, log out. |
| `ScheduleCalendar` (`features/preventive/`) | Month view of scheduled installations with their team; the Schedule page switches List and Calendar. |

The app is a PWA: `public/manifest.webmanifest` (start `/field`), `public/sw.js` (app shell cache, never
API responses), registered in `main.tsx` in production only. Check with `scripts/verify_field.mjs`.
Requirements of the design alignment meeting and the API gaps: `docs/field-team/design_alignment_handoff.md`.

### 7.5b Risk level at acknowledge: `src/features/eventRisk/` (TFV 342)

The AI level of an event (`priority`, or none when `aiRated === false`) never changes. The level set
in the acknowledge dialog is stored once in `eventRiskStore` and merged into events by
`EventsContext` as `riskAck`. Use `effectivePriority` (`data/eventSelectors.ts`) for filters, counts
and sorting. There is no adjust outside acknowledge (`EVENT_RISK_CFG.allowAdjustOutsideAcknowledge`).

| Component | Use for |
| --- | --- |
| `EventRiskLevel` | The only place an event level is shown: acknowledged level, "(AI: High)" beside it when they differ, tooltip with who, when and why. |
| `AcknowledgeDialog` | Acknowledge with Risk level and Reason. Show it only for roles where `canAcknowledge(role)`. |

### 7.6 Asset register: `src/features/assets/` (and `src/features/sites/`)

The single source for assets, cables, passive protection, categories, feature states and imports.
Read through `hooks.ts` (`useAssets`, `useAsset`, `useCables`, `useCategories`,
`useFeatureStates`, `useAssetPermissions`...), write through `assetsApi`. Sites come from
`useSites`. The older `useAssets` in `AssetsContext` serves only the pole and device pages.

| Component | Use for |
| --- | --- |
| `CategoryBadge`, `CategoryAvatar` | The only category visuals. A colour is a preset key or a custom hex, applied through `categoryVariables` and the `category_*` classes. |
| `ColourField` | Swatch button with presets, a custom colour, hex input, preview and a contrast warning. |
| `LayerBadge` | Category badge for the layer in an import file name. |
| `AssetReference` | A mention of an asset on another page, with deleted state and Restore. |
| `RegisterShell`, `Breadcrumbs`, `RegisterList`, `RecordTable` | Tab pages and register tables with selection. |
| `RecordPage`, `DetailCard`, `RecordTimeline` | Asset and cable detail frame, labelled values and history. `DetailCard bento icon` gives the bento frame used on roller and request records. |
| `LineMap` | Satellite MapLibre map for cable lines, a picked point, sized `points` circles (`ink` sets the colour of the number) that can open a popup (`onSelectPoint`, `renderPointPopup`), `chips` (code labels) and `range` (dashed circle). |
| `DeleteRecordDialog` | Soft delete confirmation. |

### 7.7 Lib utilities to reuse (don't re-implement)

`lib/dateTime.ts` (`getServerNow`, `parseDate`, `formatAbsoluteMYT`, `formatRelativeTime`,
`formatEventDate`…), `lib/geo.ts` (`formatCoordinates`, `formatDistance`,
`haversineDistanceMeters`, `validateCoordinatePair`), `lib/permissions.ts`, `lib/selection.ts`
(URL entity selection), `lib/popupPlacement.ts`, `lib/caseGates.ts`, `lib/riskAssessment.ts`,
`lib/eventSourceLabels.ts`, `lib/liveCameras.ts`, `lib/liveGroups.ts`,
`lib/utils.ts` (`cn`, `formatId`), and `config/slaPolicy.ts`. CSV export follows
`build*CsvContent` + `export*ToCsv` in `data/*Selectors.ts`.

---

## 8. Reference implementations (copy these patterns)

| Need | Copy from |
| --- | --- |
| List/register page (URL state, KPIs, toolbar, table, map, bulk, dialogs, tablet) | `pages/Poles.tsx` + `components/assets/Poles*` |
| Entity detail page (header, 8/4 grid, tabbed card, sticky aside) | `pages/PoleDetail.tsx` |
| Workflow detail (tracker, gated tabs) | `pages/CaseDetail.tsx` + `components/cases/detail/` |
| Admin catalog (table, filters, history tab, dialogs) | `pages/TagManagement.tsx` |
| Form page | `pages/CreateDevice.tsx` |
| Impact-checked, reason-required destructive dialog | `components/assets/dialogs/DeletePoleDialog.tsx` |
| Edit dialog with dirty state and unsaved guard | `components/assets/dialogs/EditPoleDialog.tsx` |
| History/timeline sheet | `components/events/detail/RiskHistorySheet.tsx` |
| Map page | `pages/AssetMaps.tsx` + `components/asset-maps/` |
| Preview lab and preview adapter | `src/preview/*`, `features/tags/` |

### 8.1 Page skeleton

```tsx
// AppShell <main> already applies p-4 lg:p-6 and scrolling.
<div className="w-full max-w-[1600px] mx-auto pb-16">
  <div className="sr-only" role="status" aria-live="polite">{`Showing ${n} poles.`}</div>
  {/* Header: see PolesPageHeader */}
  <div className="flex flex-col gap-2 mb-4">
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
      <Link to="/overview" className="hover:text-foreground transition-colors">Falcon</Link>
      <ChevronRight className="size-3 text-muted-foreground" />
      <span className="text-foreground font-semibold">Page</span>
    </nav>
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Title</h1>
        <p className="text-xs text-muted-foreground mt-1 max-w-2xl">One-sentence purpose.</p>
      </div>
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {/* outline secondary actions (Refresh, Export), then ONE primary action */}
      </div>
    </div>
  </div>
  {/* KPI strip → toolbar → table/map → bulk bar → dialogs */}
</div>
```

Breadcrumb labels come from `config/navigation.ts`: "Falcon › {section item} › {page}".

### 8.2 Card / section

```tsx
<section aria-label="Site details" className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
  <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
    <div className="flex items-center gap-1.5">
      <Building2 className="size-4 text-primary" />
      <h3 className="text-sm font-semibold text-foreground">Section title</h3>
    </div>
    {/* optional meta / action */}
  </div>
  <dl className="p-4 space-y-3.5 text-xs">
    <div><dt className="text-muted-foreground mb-0.5">Label</dt><dd className="text-foreground">Value</dd></div>
  </dl>
</section>
```

Detail layout: `grid grid-cols-1 xl:grid-cols-12 gap-5 items-start`. Main column is
`xl:col-span-8 space-y-5 min-w-0`. Aside is `xl:col-span-4 space-y-5 xl:sticky xl:top-6 min-w-0`.

### 8.3 Data table

- Container: `rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col`,
  with `overflow-x-auto` around `<table className="w-full border-collapse text-xs">`.
- `<thead className="sticky top-0 z-10 bg-muted border-b border-border">`. Header cells are
  `text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider py-2.5 px-2`.
  Sortable headers set `aria-sort` and show `ArrowUp`/`ArrowDown`/`ArrowUpDown` (`size-3`).
- Rows: `<tbody className="divide-y divide-border">`, `h-[56px] cursor-pointer hover:bg-muted`,
  and `bg-muted` when selected, with a `w-0.5 bg-primary` left bar. Cells are
  `py-2 px-2 whitespace-nowrap`.
- Clicking a row navigates to the detail page. Interactive cells call `e.stopPropagation()`. ID
  cells are `<Link className="font-mono font-bold text-primary hover:underline">`.
- Footer: "Showing X to Y of Z", a rows-per-page select (10/25/50/100), and prev/next ghost icon
  buttons with a mono `page / total` (copy `PolesTableView`).
- Always handle the **loading** (skeleton rows/cells, `animate-pulse bg-muted`), **error** (message
  plus a Retry button calling `retryLoad`), **empty** (icon, title, explanation, primary action)
  and **no-results** (explanation plus "Clear filters") states.

### 8.4 Toolbar

Status tabs are a segmented `role="tablist"` (`p-0.5 rounded-lg border border-border bg-muted`).
The active tab is `bg-segment-active text-foreground font-semibold shadow-xs` and shows a mono count pill.
The search input has a leading `Search` icon, a clear `X` button and a `/` kbd hint, styled
`h-8 pl-8 text-xs bg-card border border-input rounded-lg focus:ring-1 focus:ring-primary
shadow-xs` and debounced into filters. Filters live in a `Popover` or `DropdownMenu`, and active
filters show as removable chips with "Clear all". On tablet portrait, filters move into a `Sheet`.

### 8.5 KPI strip and bulk bar

- KPI strip: one `rounded-xl border border-border bg-card shadow-xs grid grid-cols-2 sm:grid-cols-3
  lg:grid-cols-{n}` with cells as `<button aria-pressed>` (label, icon, `text-xl font-bold
  tabular-nums` value). In guarded modules use `text-2xl` instead of `text-xl`. Clicking applies
  a filter and clicking again clears it.
- Bulk bar: a fixed bottom-center pill (`rounded-full bg-card border border-border shadow-2xl`)
  with the selected count, "Select all N matching", outline actions and a clear `X`. Return
  `null` when nothing is selected.

### 8.6 Dialog and form

```tsx
<Dialog open={open} onOpenChange={onOpenChange}>
  <DialogContent className="sm:max-w-lg p-5 bg-card border border-border">
    <DialogHeader className="pb-3 border-b border-border mb-4">
      <DialogTitle className="text-sm font-semibold text-foreground">Delete pole <span className="font-mono">{id}</span></DialogTitle>
      <DialogDescription className="text-xs text-muted-foreground">What happens and why.</DialogDescription>
    </DialogHeader>
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      {error && (
        <div role="alert" className="rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2 text-destructive flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" /><span>{error}</span>
        </div>
      )}
      <div>
        <label htmlFor="x-name" className="block font-semibold text-foreground mb-1">Name</label>
        <input id="x-name" className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary" />
      </div>
      <div className="pt-3.5 border-t border-border flex items-center justify-end gap-2">
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs">Cancel</Button>
        <Button type="submit" disabled={!valid || isSubmitting} className="h-9 px-4 text-xs font-semibold gap-1.5">
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
```

- There is no form library. Use controlled native inputs, `useState` for values and `errorMsg`,
  and an `isSubmitting` flag inside `try/finally`.
- Reset state and focus the first field when the dialog opens: `useEffect` on `open` plus
  `setTimeout(() => ref.current?.focus(), 60)`.
- Destructive or audited actions require a **reason** and show an **impact check** first.
- On success, show a toast, call `onOpenChange(false)`, then run any `onX` callback.
- Use `TagDialogContent` (or the same switch) when the dialog must become a bottom sheet on tablet.

### 8.7 Feedback

- Toasts: `addToast('success', 'Restored pole TPG_P010.')`. Messages are sentence case, use the
  past tense and end with a period. Pass `title` for important outcomes. Pass `action` for undo.
- Inline banners: error `role="alert"` (destructive tokens). Info uses `InlineNote` or
  `bg-status-info-tint text-status-info border-status-info-border`.
- Preview or unconnected backend: show the `PreviewNotice` badge or the "Preview data" pill, and
  disable unavailable actions with the reason "Not available yet".

---

## 9. Accessibility and copy checklist

- Every input has a visible `<label htmlFor>`. A placeholder is never the only label.
- Never rely on color alone. Pair status colors with an icon and text, which is what the badges
  already do.
- Every icon-only button has an `aria-label`. Custom tabs use `role="tablist"`/`role="tab"` with
  `aria-selected`. Toggle cells use `aria-pressed`. Sortable headers use `aria-sort`.
- Errors use `role="alert"`. Live result counts use `role="status" aria-live="polite"` (sr-only).
- Keep the focus visible (`focus-visible:ring-*`). Never remove outlines without a replacement.
  Restore focus after dialogs close (`finalFocus`).
- Touch targets are at least 44px in tablet mode.
- Copy: sentence case, plain and truthful. Say what is actually computed: "Checked from loaded
  registry", not "Verified". Use the domain vocabulary already in the code (pole, cable span,
  device, event, case, site; "In case", "Not reviewed"). Use MYT for absolute times.

---

## 10. Testing

- Tests live in `src/test/*.test.ts` and use `node:test` + `node:assert/strict`, run by Node's
  native TypeScript support. Import source files with **relative paths and the `.ts`
  extension**. No DOM or React rendering. Test pure logic: selectors, adapters, permissions,
  invariants, URL state, and style contracts (regex over source files).
- Name files `<module>_invariants.test.ts`, `<module>_<topic>.test.ts`, and add
  `*_production_exclusion.test.ts` for preview code.
- Any new selector, adapter, permission rule or business rule needs a test. A new feature folder
  with UI should add itself to a style-contract test, like `tags_style.test.ts`.
- Browser verification scripts (`scripts/verify_*.mjs`) use Playwright Chromium against a running
  dev or preview server and write screenshots to `qa/<feature>/` at 820, 1180 and 1440 widths in
  light and dark.

---

## 11. Git

- Use conventional commits with the module as scope: `feat(assets): …`, `fix(tags): …`,
  `test(tags): …`, `feat(event-detail): …`. Use imperative mood and lowercase after the colon.
- `main` is the only long-lived branch, because this prototype exists for preview by the FE team. Run the
  checks in §0 before every push: Vercel builds `main`.

---

## 12. Pitfalls and things not to do

- Don't add new UI libraries: no MUI, no Headless UI, no new icon set, no CSS-in-JS. The stack in
  §1 is complete. Tables are hand-written (§8.3).
- Don't create a second toast system, permission system, date formatter or map initializer. Use
  the ones in §7.
- Don't fetch from real endpoints. Mutations go through contexts or adapters with simulated
  latency. The one exception is open public data for the map information layers (§7.4h), read only, with
  sample data behind it.
- Don't leak preview fixtures into production (`npm run build` runs a leak check). The one exception
  is `npm run build:demo`, which the public Vercel site uses: gate prototype data with
  `import.meta.env.DEV || import.meta.env.VITE_DEMO_DATA === 'true'`.
- Don't hard-code site names, roles or "now". Use `selectedSite`, `getRoleFromAccountLabel` and
  `getServerNow()`.
- When you add a design token, define it for **both** light (`:root, .theme_light`) and dark
  (`.dark, .theme_dark, [data-theme="dark"]`) in `src/index.css`, then expose it in
  its `@theme` block.
- **When you add a reusable component, update §7 of this file.**
- Tailwind v4 in this repo: the files in `src/styles/` load into the `legacy` cascade layer, below
  Tailwind. Never import a style file outside a layer: unlayered CSS beats every utility. Breakpoints are
  all in px (mixed units sort wrongly) and the `text-*` line heights are fixed rem values, as in v3. Keep
  both when you touch the `@theme` block.
