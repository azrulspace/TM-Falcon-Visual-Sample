# TM Falcon: visual prototype

FALCON is an operations console for a utility and telecom network: poles, cables, cameras, AI detected
events, cases, risk and predictions. This repository is a **front end prototype**. It shows the developer
team how the product looks and behaves, and what data each screen needs.

There is no backend. All records are sample data, and changes are saved in your own browser.
A feature that has no service yet says "Not available yet" on the screen.

**Contents:** [Quick start](#quick-start) · [Commands](#commands) · [Roles](#roles) ·
[Screens and where they live](#screens-and-where-they-live) · [Project structure](#project-structure) ·
[How data flows](#how-data-flows) · [Connect a real service](#connect-a-real-service) ·
[Design system](#design-system) · [Before you push](#before-you-push) · [Documents](#documents)

## Quick start

You need Node.js 22.18 or newer, because the tests run TypeScript directly.

```bash
npm install
npm run dev
```

Open http://localhost:5173. You are signed in as Admin.

The maps work without a token on a fallback style. For the Mapbox styles and live traffic, create
`.env.local` in the project root. Git ignores this file.

```bash
VITE_MAPBOX_TOKEN=your_public_token
```

| Variable | Default | What it does |
| --- | --- | --- |
| `VITE_MAPBOX_TOKEN` | empty | Mapbox map styles and the live Traffic layer |
| `VITE_DEMO_DATA` | `true` in `.env.demo` | Puts the prototype data in a build |
| `VITE_TAGS_PREVIEW` | on | `false` makes tags, manual events, preventive work and roller records read only |
| `VITE_SITES_PREVIEW` | on | `false` makes sites read only |
| `VITE_ASSETS_PREVIEW` | on | `false` makes the asset register read only |

The three preview switches show in development what a build without a service looks like.

To start again with fresh data, open the account menu, then **Prototype tools**. It also simulates a slow
network, a failed save and a conflict.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 5173 |
| `npm test` | Unit tests and the style guard |
| `npm run lint` | oxlint |
| `npx tsc -p tsconfig.app.json --noEmit` | Type check |
| `npm run build` | Production build. The features in [How data flows](#how-data-flows) that use an adapter are read only |
| `npm run build:demo` | Build with the prototype data. Vercel runs this one |
| `npm run preview` | Serves the last build |
| `npm run style:check` | Lists styles outside the design system |
| `npm run design:handoff` | Rebuilds the design token package |

## Roles

| Role | What it sees |
| --- | --- |
| Admin | Everything, including Administration. Can view the system as another role |
| Operator | The web console without Administration. Approves and schedules requests |
| Field | The Field Team app at `/field`, made for a phone |
| System, Viewer | View access to the threat pages |

An Admin changes the role in the account menu, under **View the system as**. A banner then shows the role in
use and the way back. The sample accounts for the sign in page are in `src/data/accounts.ts`.

Permission rules are pure functions, never checks inside a component: `src/lib/permissions.ts` for the shared
modules, `src/features/threats/config.ts` for the threat pages and `src/features/field/access.ts` for the
field app.

## Screens and where they live

| Screen | Address | Start reading here |
| --- | --- | --- |
| Overview | `/overview` | `src/pages/Overview.tsx`, `src/components/overview/` |
| Animal and rodent | `/threats/animal` | `src/pages/ThreatPage.tsx`, `src/features/threats/` |
| Rollers and their results | `/threats/animal/deterrent` | `src/features/deterrent/` |
| Installation requests and schedule | `/threats/animal/preventive` | `src/features/preventive/` |
| Construction, Theft and vandalism | `/threats/construction`, `/threats/theft` | `src/features/threats/config.ts` |
| Predictive | `/predictive/:threatId` | `src/features/predictive/` |
| Events | `/events`, `/events/new`, `/events/:id` | `src/pages/Events.tsx`, `src/components/events/` |
| Cases | `/cases`, `/cases/:id` | `src/pages/Cases.tsx`, `src/components/cases/` |
| Assets and cables | `/assets`, `/cables` | `src/features/assets/` |
| Devices | `/assets/devices` | `src/pages/Inventory.tsx`, `src/components/assets/devices/` |
| Live view | `/live/single`, `/live/monitor` | `src/pages/LiveViewPage.tsx`, `src/components/live/` |
| Risk | `/risk` | `src/pages/Risk.tsx`, `src/components/risk/` |
| Administration | `/settings/sites`, `/settings/tags` | `src/features/sites/`, `src/features/tags/` |
| Field Team app | `/field` | `src/features/field/` |

Every route is in `src/App.tsx` and the sidebar is in `src/config/navigation.ts`. The sections and pages of a
threat are data: change `THREAT_STRUCTURE` in `src/features/threats/config.ts`, not the page.

## Project structure

```
src/
  App.tsx       Providers and every route
  pages/        Route pages. Each one puts module components together
  components/   ui/ (primitives), common/ (shared), and one folder per module
  features/     Self-contained features: types, rules, data adapter, hooks and UI
  contexts/     Shared state of events, cases, assets, overview and live video
  data/         Sample data and pure filter, sort and count functions
  lib/          Pure helpers: dates, coordinates, permissions
  config/       Sidebar, page titles and response time policy
  types/        Shared domain types
  styles/       Design tokens and base CSS
  test/         Unit tests
docs/           Design tokens, handoff notes and audits
scripts/        Checks and browser walks
qa/             Reference screenshots
```

Main libraries: React 19, TypeScript, Vite 8, Tailwind CSS 4, Base UI, React Router 7, MapLibre, Mapbox and
Recharts. The exact versions are in `package.json`.

## How data flows

```
sample data → context or feature store → selectors and rules → page → components
```

There are two patterns:

| Pattern | Used by | How it works |
| --- | --- | --- |
| Context | Events, cases, poles, devices, overview, live view | `src/contexts/` holds the state, `src/data/*Selectors.ts` filters and counts |
| Feature store | Tags, sites, asset register, preventive work, roller records, manual events | One API object in `store.ts`. Screens read through hooks and write through the API |

Use the feature store for new work. `src/features/tags/` is the reference, explained in its
[README](src/features/tags/README.md).

Two parts read live public data: the weather forecast and the weather warnings on the Overview map
(MET Malaysia). Map tiles and the sample videos also come from outside.

Pages are easy to share: lists keep their filters, sorting and page number in the address.

## Connect a real service

1. Find the API type of the feature, for example `TagsApi`. It is the contract. It is in `types.ts` for tags,
   sites and assets, and in `localAdapter.ts` for preventive work, rollers and manual events.
2. Write an adapter with the same methods that calls your service. `localAdapter.ts` shows the expected
   behaviour, including errors and conflicts.
3. Use it in `store.ts` in place of the read only adapter.
4. Keep `rules.ts`. It holds the business rules, has tests and does not depend on React.

The screens stay the same. The fields that the service must provide, and the gaps known today, are in the
[threat pages handoff](docs/threats/threat_pages_handoff.md) and the
[field team handoff](docs/field-team/design_alignment_handoff.md).

## Design system

| What | Where |
| --- | --- |
| Rules, component catalog and page patterns | [AGENTS.md](AGENTS.md) |
| Token values | `docs/design-system/tokens.json` |
| Token package for another project | [docs/design-system/handoff](docs/design-system/handoff/README.md) |
| Figma screens and style guide | [TM Falcon UI UX](https://www.figma.com/design/fejuZScaNG788bbA7wDngC?node-id=2606-8), pages `New Visual UIUX` and `UI Style Guide` |

The rules that matter most:

- Use the semantic classes, for example `bg-card` and `text-muted-foreground`. Never a hex colour, a Tailwind
  palette colour or a `dark:` class.
- Dark is the main theme. Light must work too.
- Search the component catalog in section 7 of `AGENTS.md` before you build a component.
- Do not change a token without the approval of the project owner.

The style guard in `npm test` fails when a file adds a style outside the design system.

## Before you push

Read section 0 of [AGENTS.md](AGENTS.md) before you change code. AI tools must follow the same file.

```bash
npx tsc -p tsconfig.app.json --noEmit
npm run lint
npm test
npm run build:demo
```

- Look at the changed screens in both themes, and at tablet width.
- Name commits by module: `feat(assets): add import history`.
- Add a test for every new rule, filter or permission. Tests are in `src/test/` and cover logic, not rendering.
- Add a reusable component to section 7 of `AGENTS.md` in the same commit.

## Documents

| Topic | Document |
| --- | --- |
| Threat pages and data contracts | [threat_pages_handoff.md](docs/threats/threat_pages_handoff.md) |
| Charts and findings of History and patterns | [history_chart_rules.md](docs/threats/history_chart_rules.md), [history_finding_rules.md](docs/threats/history_finding_rules.md) |
| Field Team app: access, routes and flow | [field_team_architecture.md](docs/field-team/field_team_architecture.md) |
| Field Team app: requirements and API gaps | [design_alignment_handoff.md](docs/field-team/design_alignment_handoff.md) |
| Copy and Deterrent audit | [copy_and_deterrent_audit.md](docs/design-audit/copy_and_deterrent_audit.md) |
| Sites | [SITES_REPORT.md](docs/sites/SITES_REPORT.md) |
| Assets and cables | [ASSETS_FINAL_REPORT.md](docs/assets/ASSETS_FINAL_REPORT.md) |

These documents describe the prototype on the day they were written. When a document and the code differ,
the code is right.
