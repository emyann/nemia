# apps/docs — the site: the home page and the documentation

Pages for a person who will use Nemia, on Astro Starlight: getting started, a short page for each thing met day to day (nodes, gates, checks,
cards …), the ideas (factories, workflows, how a run lives, Nemia), how to make a factory one's own, the guides, the reference, how Nemia works inside, and a glossary. It sits beside the
layers, not among them: it imports `ui`, by its entries, to draw a closeout's parts, and no other workspace package
(`test/structure.test.ts`); the rest is the repository's text, read at build by path from its root. A page holds built material only; a term designed and not built sits in the glossary under its `planned` badge.

One Astro app serves both at https://nemia.run: the home page at `/` (`src/pages/index.astro`) and the docs under `/docs/`, which Starlight
draws from `src/content/docs/docs/`. The addresses the docs had at the root are redirects (`astro.config.mjs`).

## The home page

- Its words are `src/landing/copy.ts`, its look `src/landing/landing.css`: the board's, dark alone, with a hue of its own for each card,
  drawn under the pointer and in the card's drawing.
- **The sample run stops at its gate until the visitor answers it** (`src/landing/run.ts`, drawn by
  `stage.ts`). The markup holds the run at that gate, so a reader
  with no script, or who asks for less motion, sees it whole.
- **The search dialog grows out of its button** and shrinks back into it, as the board's dialogs do, and fades where Ctrl+K opened it
  (`src/search.ts`, its closing in `src/styles/board.css`). The landing keeps a motion of its own.
- **Anime.js plays what moves by itself** (the title, the run, the cards' drawings) and **Motion what follows the visitor** (the pointer, the
  scroll, a press; `src/landing/hue.ts`, `page.ts`). Nothing is hidden in the stylesheet for a script to show, but the title, which shows
  itself after 2.5 seconds if no script does.
- The team's names are read from the template at build (`src/landing/team.ts`), by role.
- The workflow it shows (`FILES`) is one Nemia loads, held by `tools/guards/test/home-page-workflow.test.ts`.
- **Its links into the docs are checked by `built.ts`**, page and anchor, since the links validator reads the docs' own pages alone.
- `public/share.png` is the picture a link to the site is shared with: the first screen at 1200 by 630, taken by hand after it changes.
  Every page's head declares it (`src/share.ts`), the 404 and the redirects included, and `built.ts` refuses one that does not.

## Pages and diagrams

- **A page shows more than it says**: at most 120 words before its first block of code, picture or diagram, one such visual for every 400
  words (a view drawn beside its JSON is one), and 2,500 words in all, held by `test/bound.test.ts` for every sidebar group but Reference, How it works inside and the
  Glossary (`OUTSIDE`). A block of one or two lines ends the opening and counts for no visual, and a table is words. A page past it moves
  what is looked up to a Reference page.
- **A file of the repository is shown by a ```` ```snippet ```` fence** holding its path, and `frontmatter` on a second line to show that alone
  (`src/snippet.ts`, which lists the folders it reads): a node or a gate is shown as a file Nemia loads, never a copy that drifts.
- **A package's generated document is shown by a ```` ```generated ```` fence** holding its path (`src/generated.ts`): the database page shows `packages/agent-orchestrator/docs/database.md`, written from the migrations, and the commands page `packages/agent-orchestrator/docs/cli.md`, written from the CLI's help. The view catalog page shows two, both written by `packages/agent-orchestrator/test/view-catalog.ts`: `packages/agent-orchestrator/docs/output-shapes.md`, a table, and `packages/agent-orchestrator/docs/view-catalog.md`, whose second-level headings are the list of the parts.

- **A state machine's diagram is its code's**, and so is a layer's model (an `erDiagram`, the model page's two): a page names it with
  an empty fence, ```` ```mermaid diagram=<name> ````, and `src/mermaid.ts` reads it at build from between its `diagram:<name>`
  markers in `packages/*/README.md` or `packages/*/docs/`.
- **The Glossary's terms are the tables' rows**: each context keeps a `glossary.json` at its door, and `src/glossary.ts` draws the
  page's ```` ```glossary ```` fence, which lists the contexts' ids one a line, as one section per context. A new context's id goes
  into that fence, in the map's order; a table the fence omits, an id with no table, or an id two tables give fails the build, and
  `test/glossary.test.ts` refuses a term's type its workspace does not export. `test/names.test.ts` reads the tables' texts as it reads
  a page.
- **Every diagram is Mermaid drawn by Pele** (`pele`, `src/mermaid.ts`), at build: a line it cannot read fails the build, naming the line.
  A state machine is drawn with one arrow from a state to another, its transitions' labels stacked (`bundled`). One far wider than the
  column (`data-zoom`) is drawn whole and zoomed by the reader (`src/zoom.ts`). A long row of a flowchart is unreadable in the column:
  write it `TD`. Every diagram a package's docs hold is read by Pele in `test/mermaid.test.ts`, drawn on a page or not.
- **The look is the board's** (`packages/ui/DESIGN.md`): `src/theme.ts` reads the colours from `packages/ui/theme/theme.css` at build, so no
  colour is written here, and `src/styles/board.css` sets them on Starlight's variables with the board's faces, its cut frame and its
  ground. A role the stylesheet starts to read is added to `ROLES`, which `test/theme.test.ts` holds equal to what it reads.
- **The board is shown by its own approved pictures** (`apps/web/test/approved/`), on the docs' pages and on the home page, so they follow
  the board: a story renamed there fails this build. A page puts one in a `<div class="board">`, or in a `<div class="board-top" style="--height: <pixels>">`
  that cuts it at that height; either scrolls sideways in its own box where the column is narrow. The pictures are dark in both themes. Each picture
  and each snippet's file is an input of `docs#build` and `docs#test` and a path of `pages.yml`, held by `test/inputs.test.ts`.
- **The section being read is drawn as the sidebar's open page is**, plain ink on the selection's fill, with a rule of ink at its start: the
  fill alone is too close to the ground to be a sign. One rule of `board.css` draws it in the wide list and in the folded one, it does
  not move, and `test/current-section.test.ts` holds its contrasts in both themes.
- **What is read is Barlow at 17 pixels, in lines of about 75 characters** (`--measure`): at 16 its stops fall below the line. A table, a
  diagram and a block of code keep the whole column.
- A backticked span with a space in it, or a colon that no digits follow, is read by no check of a page's citations: a command
  (`npm run dev`) or a key with its colon passes unread, so a name the code does not have yet is said in words.
- **The sidebar is `src/sidebar.ts`**, the one list of the pages, and `built.ts` fails the build on a page it names that is not built: a
  new page is added there, in the group a reader would look for it in.
- **A page links to another by its path from the site's root** (`/docs/install/`).
- **A path of the repository is written in backticks and nothing more**: one from `apps/`, `packages/`, `docs/` or `tools/` is linked at
  build to its file on main, a folder to its listing (`src/repo-paths.ts`, the last of the site's plugins, so a glossary table's too),
  and one that names nothing fails the build, naming the page and the path. A file of the root or of a dotted folder (`CLAUDE.md`,
  `.claude/settings.json`) is left as text, since it is as often the reader's own: a page that means Nemia's writes the link to
  `blob/main/` by hand, and the build checks that too. `test/names.test.ts` refuses a cited path that is moved or removed, in the change
  that moves it, so `docs#build`'s inputs and `pages.yml`'s `paths` do not list every place a page cites; `docs#test`'s inputs do.
- **A link is to a page or an anchor that is there**: `starlight-links-validator` fails the build on one that is not, its heading's slug
  included.

## Drawings of a closeout

- **`<Drawn view="…" />`** (`src/views/Drawn.astro`) draws a view beside its JSON, with the parts the board draws with (`ui/parts`). It names
  an example of `src/views/examples.ts`: one for each part of the catalog, and two whole ones, `closeout` and `gate`. A `generated` fence
  whose second line is `drawn` draws each section's.
- **The builtin skill's worked step is drawn from its own file** (`src/views/worked.ts` reads
  `packages/agent-orchestrator/skills/build-a-step/example.yaml`), never from a copy: `survey`, `surveyGate`, and `surveyDefault`, its closeout
  with no view. A gate's example (`gate: true`) is filled by `writtenGateViewOf`, which adds back only what approving acts on
  (`src/views/filled.ts`).
- **A new part of the catalog needs an example** (`test/examples.test.ts`), and an example is a view Nemia loads: an unknown part or a wrong
  prop is refused by `tools/guards/test/docs-views.test.ts`, naming the pages that draw it, since the docs import no layer; so is an example no
  page draws. `built.ts` refuses a view drawn empty.
- **What is only read is HTML and sends no script** (`draws: 'reads'`). A part that moves on a press, or is answered, is hydrated once it is in
  view; an answered one is drawn twice, read and then answered (`TriedView`), a whole gate (`draws: 'gate'`) once, answered, and an answer
  goes nowhere. Its props are plain data. With scripts off a drawing reads whole: a part that waits for one says so with `noscript:`, as
  `Files` does, whose pair then stands side by side (`apps/web/test/e2e/no-script.test.ts`).
- **The drawings' sheet is theirs alone.** Tailwind builds `src/views/views.css`, and `src/views/scoped.ts` puts each rule under
  `[data-parts]` and reads dark from the docs' theme select; the board keeps following the system. The other way, a rule of `board.css` that
  reaches a tag anywhere on a page ends in `:not(:where([data-parts] *))`. `test/views-sheet.test.ts` holds both.
- **A page that draws nothing loads nothing of it**, and no page is given a face twice: `views.css` loads only the weights `board.css` does not
  (`built.ts`).
- **What it costs**, gzipped, on each of the three pages that draw (Customize a factory, Closeout views, View catalog): 80 KB of styles
  (29 KB on any other page), the same script as any other page at first, then 350 KB as the first part that moves comes into view. The build peaks near 1.4 GB, from 1 GB. What the parts are drawn with is left out of the
  prerender bundle (`drawnWith` in `astro.config.mjs`), which saves 400 MB. A part hydrated for no reason is weight: draw it `reads`.

## Publishing

`.github/workflows/pages.yml` builds the site and publishes it to GitHub Pages, at https://nemia.run, on each push to main
that changes what the build reads: this folder, `packages/ui` and the `packages/objects` it draws from, the board's pictures, and the packages' docs, glossary tables and example files. A plugin that reads the
repository somewhere new adds that path to the workflow's `paths`.

Visits are counted by Cloudflare Web Analytics, with no cookie: `src/analytics.ts` is the script every page carries, and `built.ts` refuses
a page without it. They are read in the owner's Cloudflare account.

## Checks

- `npm run dev` serves the site on :4321, `npm run build` writes `dist/`; `npm run preview` serves the build, for pictures in light and
  dark (the theme select, or `localStorage['starlight-theme']`).
- `npx vitest run test/<file>.test.ts` from here runs one test file. **No test builds the real site**: `npm run build` runs `astro build`
  and then `built.ts` over `dist/`, which is where the pages and the one home of each code-drawn machine are asserted.
  `test/build.test.ts` builds this site's own configuration pointed at scratch pages with a broken link (`srcDir`) and nothing else;
  it needs the temporary folder on the checkout's own mount, since Astro renames files into it: behind a run's wall, where it is not, give it
  `TMPDIR="$PWD/.astro/tmp"`. That build is a child process near 1.2 GB, apart from the test's own process. That is the
  toolchain's native floor, not the site's: search off, the mermaid plugin off or a heap cap leaves it over 1 GB, and the links
  validator has no entry to call outside a build.
- That build writes this folder's `.astro/`, ignored: a test build and a `npm run dev` at once overwrite each other's types. A test
  holds no fact of `.astro/dev.json` but the pid it names: a person's `npm run dev` owns that file, and an equality on it read before
  and after a test made their write the test's failure.
- **The prerender environment inlines its dependencies on `astro build` alone** (`prerenderInlinedOnBuild` in `astro.config.mjs`): the build
  needs it for `cookie`, and in dev it makes Vite's runner evaluate CommonJS `picomatch` with no `require`. `test/build.test.ts` starts
  dev through `dev()` in a child (`test/dev.ts`), which writes no `.astro/dev.json`, and fails on the prerender server's error.
