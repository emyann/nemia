# ui

What Nemia's surfaces draw with: the design system kit, the theme made from one `DESIGN.md`, and the colours the kit has no role for.
The board and the documentation site draw with it, and so can any page that knows nothing of the board: no Vite, no router, no api.

## Use it

Name `"ui": "*"` in the workspace's `package.json`, import the stylesheet after Tailwind's, then take a part from the kit:

```css
@import 'tailwindcss';
@import 'ui/styles.css';
```

```tsx
import { Button, Card, Title } from 'ui/ds';
```

| Entry | What it is |
|---|---|
| `ui/ds` | the kit whole |
| `ui/ds/components/<Part>` | one part, for a file that loads little |
| `ui/ds/components/loading-button` | the recipe of a loading button: its glyph and its words |
| `ui/ds/utils`, `ui/ds/icons` | the kit's class merge and its icons |
| `ui/parts` | Nemia's own parts: what a step's closeout is drawn with, each alone or a whole view |
| `ui/facts/<name>` | what the parts are drawn from: pure functions and types |
| `ui/styles.css` | the theme, the meanings' colours, the diff's colours, and the classes the kit writes |

The sheet names the package's own source to Tailwind, which reads none under `node_modules`; a surface has nothing to add for it. It loads
no font: a surface loads the faces `DESIGN.md` names, as `apps/web/src/styles.css` does. Its dark scheme follows the system; a surface whose
reader picks a scheme rewrites the sheet's media queries as it builds, as `apps/docs/src/views/scoped.ts` does.

The package ships its source, TypeScript and TSX, and builds nothing: the surface's bundler compiles it. Vite does so as it is, and so
does Next for a workspace package: Turbopack under both routers, webpack under the App Router. A file that
holds state or answers a press says `"use client"`, so a page drawn on a server takes the kit too.

## Draw a closeout

A view is a tree of named parts the api serves with a closeout. `WholeView` draws one whole, read only, from plain data: hand it what came
as JSON and no function.

```tsx
import { WholeView } from 'ui/parts';

<WholeView view={closeout.view} plain={{ state: 'settled', data: { run: 'r-1', step: 'design', output: closeout.output } }} />;
```

`data` takes more where the surface has it: the questions, the budgets, the changes, the asks and the files. To let a visitor try the parts that take an
answer, with nothing behind them, draw `TriedView` with the same props. To show a view from its author's files, fill it first with
`writtenViewOf`, or with `writtenGateViewOf` where it is a gate's (`ui/facts/writtenView`); either makes Nemia's own view from null. A
surface that lets a person answer for real draws `ViewNode` with a `ViewContext` of its own, which adds what writes each answer.

## What is in it

- `src/ds` — the kit, vendored as its registry ships it.
- `src/parts` and `src/facts` — Nemia's own parts and the facts they are drawn from. `stories/` holds what their stories share.
- `DESIGN.md` — how Nemia looks, and why. `theme/` is generated from it.
- `styles/` — the sheet a surface imports, and `meanings.css`, the colours beside the theme.
- `.claude/skills/` — the kit's four skills, pinned with it.

How to change each is `CLAUDE.md`.
