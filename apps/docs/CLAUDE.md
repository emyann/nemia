# apps/docs — the documentation site

Pages for a person who will use Nemia, on Astro Starlight: what Nemia is, the map of its four parts, a page for each part and idea
(the runtime, A2A, workflows, agents, factories, how a run lives, Nemia), a glossary, and getting started. It sits beside the
layers, not among them: it imports no workspace package and depends on none, and reads the repository's text at build, by path from
its root. A page holds built material only; a term designed and not built sits in the glossary under its `planned` badge.

## Pages and diagrams

- **A package's generated document is shown by a ```` ```generated ```` fence** holding its path (`src/generated.ts`): the database page shows `packages/agent-orchestrator/docs/database.md`, written from the migrations.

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
- **The look is the board's** (`apps/web/DESIGN.md`): `src/theme.ts` reads the colours from `apps/web/theme/theme.css` at build, so no
  colour is written here, and `src/styles/board.css` sets them on Starlight's variables with the board's faces, its cut frame and its
  ground. A role the stylesheet starts to read is added to `ROLES`, which `test/theme.test.ts` holds equal to what it reads.
- **The home page shows the board by its own approved picture** (`apps/web/test/approved/pages-runs--one-waits-on-you.png`), so it follows
  the board: a story renamed there fails this build. Its path is an input of `docs#build` and of `pages.yml`, as any new picture's is.
- **What is read is Barlow at 17 pixels, in lines of about 75 characters** (`--measure`): at 16 its stops fall below the line. A table, a
  diagram and a block of code keep the whole column.
- A backticked span with a space in it, or a colon that no digits follow, is read by no check of a page's citations: a command
  (`npm run dev`) or a key with its colon passes unread, so a name the code does not have yet is said in words.
- **The sidebar is `src/sidebar.ts`**, the one list of the pages, and `built.ts` fails the build on a page it names that is not built: a
  new page is added there, in the group a reader would look for it in.
- **A page links to another by its path from the site's root** (`/install/`), never with the base path: `src/base.ts` puts it there
  (`base` in `astro.config.mjs`, `/nemia` on GitHub Pages, emptied when the site has a domain of its own).
- **A link is to a page or an anchor that is there**: `starlight-links-validator` fails the build on one that is not, its heading's slug
  included.

## Publishing

`.github/workflows/pages.yml` builds the site and publishes it to GitHub Pages, https://emyann.github.io/nemia/, on each push to main
that changes what the build reads: this folder, the board's theme and picture, and the packages' docs and glossary tables. A plugin that reads the
repository somewhere new adds that path to the workflow's `paths`.

## Checks

- `npm run dev` serves the site on :4321, under `/nemia/`, `npm run build` writes `dist/`; `npm run preview` serves the build, for pictures in light and
  dark (the theme select, or `localStorage['starlight-theme']`).
- `npx vitest run test/<file>.test.ts` from here runs one test file. **No test builds the real site**: `npm run build` runs `astro build`
  and then `built.ts` over `dist/`, which is where the pages and the one home of each code-drawn machine are asserted.
  `test/build.test.ts` builds this site's own configuration pointed at scratch pages with a broken link (`srcDir`) and nothing else;
  that build is a child process near 1.2 GB, apart from the test's own process. That is the
  toolchain's native floor, not the site's: search off, the mermaid plugin off or a heap cap leaves it over 1 GB, and the links
  validator has no entry to call outside a build.
- That build writes this folder's `.astro/`, ignored: a test build and a `npm run dev` at once overwrite each other's types. A test
  holds no fact of `.astro/dev.json` but the pid it names: a person's `npm run dev` owns that file, and an equality on it read before
  and after a test made their write the test's failure.
- **The prerender environment inlines its dependencies on `astro build` alone** (`prerenderInlinedOnBuild` in `astro.config.mjs`): the build
  needs it for `cookie`, and in dev it makes Vite's runner evaluate CommonJS `picomatch` with no `require`. `test/build.test.ts` starts
  dev through `dev()` in a child (`test/dev.ts`), which writes no `.astro/dev.json`, and fails on the prerender server's error.
