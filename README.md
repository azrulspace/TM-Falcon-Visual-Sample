# TM Falcon: visual prototype

FALCON is an operations console for a utility and telecom network: poles, cables, cameras, AI detected
events, cases, risk and predictions. This repository is a **front end prototype for preview**. It shows the
frontend team how the product looks and behaves. All data is sample data and there is no backend.

## Run it

Node.js 22.18 or newer (the tests run TypeScript directly).

```bash
npm install
npm run dev          # http://localhost:5173
```

You are signed in as Admin. Open the user menu, then **Prototype tools**, to change the role or reset the data.
The maps work without a token on a fallback style. For Mapbox, put `VITE_MAPBOX_TOKEN=...` in `.env.local`. The Traffic layer of the Overview shows sample data until the token is there.

| Command | What it does |
| --- | --- |
| `npm run build` | Production build, without the prototype data |
| `npm run build:demo` | Build with the prototype data. Vercel runs this one |
| `npm test` | Unit tests and the style guard |
| `npm run lint` | oxlint |
| `npm run style:check` | Lists styles outside the design system |
| `npm run design:handoff` | Rebuilds the design token package |

## Where to look first

1. `src/App.tsx`: every route and the provider stack.
2. `src/config/navigation.ts`: the sidebar.
3. `src/pages/`: one file per route. Each page puts module components together.
4. `src/features/tags/` and its [README](src/features/tags/README.md): the newest pattern for a feature with its own data.

```
src/
  pages/        One file per route
  components/   ui/ (primitives), common/ (shared), and one folder per module
  features/     Self-contained features: types, rules, data adapter, hooks and UI
  contexts/     Shared state of events, cases, assets, overview and live video
  data/         Sample data and pure filter, sort and count functions
  lib/          Pure helpers: dates, coordinates, permissions
  styles/       Design tokens and base CSS
  test/         Unit tests
docs/           Design tokens, handoff notes and reports
scripts/        Checks and browser walks
qa/             Reference screenshots
```

Data flows one way: sample data → context or feature store → selectors → page → components.
To connect a real service, replace the local adapter of a feature (`localAdapter.ts`). The screens stay the same.

## Design system

| What | Where |
| --- | --- |
| Token values | `docs/design-system/tokens.json` |
| Package to install in another project | [docs/design-system/handoff](docs/design-system/handoff/README.md) |
| Rules, component catalog and page patterns | [AGENTS.md](AGENTS.md) |
| Threat pages and data contracts | [docs/threats/threat_pages_handoff.md](docs/threats/threat_pages_handoff.md) |
| Figma | [TM Falcon Visual Sample](https://www.figma.com/design/iZy7RZDEfR5zNyW8XjUcp4/TM-Falcon-Visual-Sample?node-id=0-1) |

Read section 0 of `AGENTS.md` before you change code.
