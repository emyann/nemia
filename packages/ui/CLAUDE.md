# packages/ui — what a surface draws with

`packages/ui` (npm name `ui`) holds the design system kit, the theme made from `DESIGN.md`, and the colours beside it. The board and
the documentation site import it, and the Design System artifact reads it; the api, the client, the orchestrator and the runtime never do (`docs/architecture.md`,
*The layers*). Nemia's own parts are here when they reach more than one surface; the rest of the board's look,
`apps/web/src/components/look`, stays the board's (`apps/web/CLAUDE.md`, *The ladder*).

## The kit

- `src/ds` and `.claude/skills/ds-{identity,build,spec,update}` are another repository's files (french-tech-homies/design-system), as its
  registry ships them (`@ds` in `components.json`). **No file of them is edited here.** The kit's `RELEASE.json` pins the skills with the
  kit: its version, and the digests of each skill file under `project`, which `test/kit-skills.test.ts` holds the folder to, file for file.
- `node src/ds/changed.mjs`, from this folder, says whether a kit file differs from the release's record: exit 0 none does, 1 some do, 2
  it cannot tell; run it before an update, since the update overwrites every file that differs. It prints the update's command, which
  covers every item held (`npx shadcn add @ds/ds --overwrite -y` while there is no adapter or preset): run it from this folder, read `git
  diff`, regenerate the theme, and run the check again until nothing is left. The message it prints, to import the kit's default theme,
  is not for us. The kit's comments name it `@/components/ui/ds`, its place in a project of one app; here it is `ui/ds`.
- The CLI also raises packages the kit already accepts, and writes each with a caret: after an update put back every line of
  `package.json` the release's notes do not name, and take the lockfile again with `npm install`.
- **The skills**, from the root: `ds-identity` (the look, `DESIGN.md` and the theme), `ds-build` (building with its parts), `ds-spec` (what
  Material says) and `ds-update` (taking a release). The project they speak of is this folder: their `DESIGN.md`, `theme/` and
  `components.json` are the ones here, and their `<kit>` is `packages/ui/src/ds`. `ds-spec`'s command is
  `node packages/ui/.claude/skills/ds-spec/md3.mjs <command>`, typed whole and alone.

## The parts

- `src/parts` holds the parts of a closeout's view (`Questions`, `Budgets`, `Changes`, `Asks`, `Files`, `Unasked`, `Values`, and `ViewNode`, which picks
  one by a node's type) and what they are drawn with; `src/facts` the pure functions they read, those a contract proves under
  `contracts/`. A new part is exported from `src/parts/index.ts`, its only door.
- **A part is told facts, never where it stands.** It takes a `ViewContext` (`src/facts/viewContext.ts`): how the view stands, what the
  viewer may do, the data it reads with what they answered so far, and `does`, what writes each answer. Null in `does` is read only,
  whatever `may` says, so one part reads and answers and there is no second one for a gate.
- **A part that waits for an answer is headed by `Asked`** (`src/parts/Asked.tsx`), which `ViewNode` draws around it while the context is `open`:
  its title, note and count from the context alone (`src/facts/askedHead.ts`), never from a surface. Changes and budgets that only read head
  themselves; once settled, a field's title heads the part as any other.
- **What needs a router or an api is lent**, as a component in `lends`: a link to a run or a card, the text of a file, a tick. Null draws
  the simpler thing: words, a link to the file, no box. The board's are `apps/web/src/components/closeout/viewLends.tsx`.
- `WholeView` draws a view from plain data (`ViewPlain`), which passes through JSON; `test/server-page.boundary.test.ts` holds it. `TriedView`
  draws the same and is answered, its answers kept in its own state and sent nowhere: the docs' and any page with no run behind it.
- **A story stands beside its part**, titled `Run/` or `Look/`, and draws from `stories/`, which only stories and tests import. The board's
  Storybook runs it: from `apps/web`, `npm run stories -- ../../packages/ui/src/parts/<file>.stories.tsx`, and its approved picture is in
  `apps/web/test/approved`.

## The theme

- `theme/` is generated, never edited: change `DESIGN.md`, then `npm run theme:generate` from this folder, or `npm run theme:generate -w ui`
  from the root, and read the warnings in `theme/DESIGN.resolved.md`. CI's build job runs it and refuses a `theme/` whose committed bytes are
  not what it writes.
- `styles/meanings.css` holds the colours the kit has no role for, the four meanings and a diff's two, written by hand in both schemes.
  `apps/web/test/palette.test.ts` and `meanings.test.ts` hold them, `test/theme-contrast.test.ts` the theme's own pairs. Every sheet of
  `styles/` is read by the board's rules of the look too, its colours, radii, sizes and moves (`boardSources`, `apps/web/test/ours.ts`).
- `styles/styles.css` is the one sheet a surface imports. Its `@source` names this package's source: Tailwind reads no package under
  `node_modules`, and without it a surface outside the board draws the kit with no focus ring (`test/stylesheet.test.ts`).

## What the code promises

- **A surface with no Vite draws it, a server page included**: no router, no query client, no client of the api, no `import.meta`, no `@/`; and a file with
  no `"use client"` calls no hook, makes no context and gives no handler of its own (`test/outside-vite.test.ts`). A new file that does
  says `"use client"` first. `test/server-page.boundary.test.ts` draws a page as a server framework bundles it; no framework's own build is run.
- **It is reached by its entries alone** (`exports`), a part by its name: `agent-orchestrator/test/contract.test.ts` refuses any other path,
  and reads `ui/ds/components/*` as a part's name with no hyphen, so a file of the kit named with one (`loading-button`) is an entry of its own;
  and the lint block for `packages/ui/src` in `.oxlintrc.json` keeps every layer's code out of it.
- **Run one test** from this folder: `npx vitest run test/<file>.test.ts`; the whole package:
  `npx turbo run test --force --continue --filter=ui`. A change here reaches the board: its e2e and its stories are due. A
  new part of the catalog also needs an example in `apps/docs/src/views/examples.ts`.
