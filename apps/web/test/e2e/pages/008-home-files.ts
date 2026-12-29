import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { PageSpec } from '../visit.ts';
import { Refused } from '../checks.ts';
import { WEB } from '../world.ts';

/**
 * The run page's parts, each by the name of its chunk and the file it is written in, from the board's `src`: the chunks Home's first
 * load must not name. Each file is checked to be there, so a part renamed or moved is said here rather than left unwatched.
 */
const RUN_PAGE_PARTS = {
  StepPart: 'components/step/part/StepPart.tsx',
  Blocked: 'components/remedy/Blocked.tsx',
  PacketChip: 'components/step/PacketChip.tsx',
  Markdown: '../../../packages/ui/src/parts/Markdown.tsx',
  StepBar: 'components/step/StepBar.tsx',
  StartRun: 'components/run/StartRun.tsx',
  ChatPanel: 'components/nemia/chat/ChatPanel.tsx',
  ViewedFile: 'components/view/ViewedFile.tsx',
  motionFeatures: 'lib/motionFeatures.ts',
  MarkdownEditorView: 'components/look/MarkdownEditorView.tsx',
} as const;

/**
 * What a page or a press loads and Home does not draw, each by a few words its code holds: a part joined to the entry has no chunk of its
 * own to be named by, so its words are looked for in the scripts themselves. Words found in no script are said here too, rather than left
 * watching nothing.
 */
const LOADED_LATER = {
  'a step of a run': 'data-step-part',
  "the receipts' sheets": 'No step of it has a check.',
  "the start form's fields": 'What to do',
  "the start of a run's bar": 'The default factory starts runs from Workflows.',
  "the new card's form": 'No factory: chosen at start',
  "the new workflow's form": 'Plain folders',
  'the gauges': 'Reading the wall…',
  'the page that asks for a token': 'Nemia asks every browser for a token.',
  "the library's blocks": 'nemia.blocks.layout',
  Markdown: 'text-[1.15em]',
  'the chart library': 'recharts',
  "the command line's flags": '[--include',
} as const;

/** What no script of the board holds, since `trimmed.ts` leaves it out of the build: words of each kind it drops. */
const LEFT_OUT = {
  "a served field's description": 'Opaque, moved by every change of what is served of the run',
  "React Aria's strings in another language": 'Fermer',
} as const;

/** The scripts the board was built into, each its name and its text. */
const scriptsBuilt = () => {
  const assets = path.join(WEB, 'dist', 'assets');
  return readdirSync(assets)
    .filter((name) => name.endsWith('.js'))
    .map((name) => ({ name, text: readFileSync(path.join(assets, name), 'utf8') }));
};

/**
 * Refuses a first load that holds what Home does not draw.
 * @param first The names of the scripts Home's `index.html` asks for.
 */
function holdsOnlyItsOwn(first: ReadonlySet<string>) {
  const scripts = scriptsBuilt();
  for (const [what, words] of Object.entries(LOADED_LATER)) {
    const holding = scripts.filter(({ text }) => text.includes(words));
    if (!holding.length)
      throw new Refused(
        `no script of the board holds "${words}", by which the guard knows ${what}: update LOADED_LATER in pages/008-home-files.ts`,
      );
    const early = holding.filter(({ name }) => first.has(name));
    if (early.length)
      throw new Refused(
        `Home's first load holds ${what} (${early.map(({ name }) => name).join(', ')}): load it where it opens (\`lazy\`), and see what reaches it with \`node tools/store-measure/entry.ts\``,
      );
  }
  for (const [what, words] of Object.entries(LEFT_OUT)) {
    const holding = scripts.filter(({ text }) => text.includes(words));
    if (holding.length)
      throw new Refused(
        `the board's scripts hold ${what} (${holding.map(({ name }) => name).join(', ')}): trimmed.ts leaves it out, so see vite.config.ts`,
      );
  }
}

/** The name of a built chunk's file, its hash cut off: `StepPart` for `/assets/StepPart-Dw1ogd47.js`. */
const chunkOf = (href: string) => (href.split('/').pop() ?? '').replace(/-[\w-]{8}\.js$/, '');

export default {
  /**
   * Home's first load, as the built board serves it: its `index.html` and the stylesheet it links. It preloads none of the run page's parts
   * (a step's part, the fixes of what blocks one, its packet chip, Markdown, the step's bar, the start form, her chat, the file
   * viewer, Motion's features, the markdown editor), which load where a person opens them, and its stylesheet names no woff file, each
   * font face being shipped as woff2 alone. Nor do its scripts hold what another page or a press draws, read by its words.
   */
  name: 'home-files',
  route: '/',
  expect: async (page) => {
    const base = page.url();
    for (const [name, source] of Object.entries(RUN_PAGE_PARTS)) {
      if (!existsSync(path.join(WEB, 'src', source)))
        throw new Refused(
          `the guard names ${name} at ${source}, which is not there: update RUN_PAGE_PARTS in pages/008-home-files.ts to where it is now`,
        );
    }
    const html = await (await page.request.get(new URL('/', base).href)).text();
    const hrefs = [...html.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"[^>]*>/g)].flatMap((tag) => {
      const href = tag[1];
      return href !== undefined && /modulepreload|type="module"/.test(tag[0]) ? [href] : [];
    });
    const leaked = hrefs.filter((href) => chunkOf(href) in RUN_PAGE_PARTS);
    if (leaked.length)
      throw new Refused(
        `Home's first load names no run-page part: ${leaked.map(chunkOf).join(', ')} — load it where it opens (\`lazy\`), or keep the route's loader out of the page's file (lib/routeLoads.ts)`,
      );
    holdsOnlyItsOwn(new Set(hrefs.map((href) => href.split('/').pop() ?? '')));
    const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].flatMap((tag) => (tag[1] ? [tag[1]] : []));
    if (!sheets.length)
      throw new Refused(
        "Home links no stylesheet, so this is not the built board's first load: build the board first (`npm run build`) and run the page again",
      );
    for (const sheet of sheets) {
      const css = await (await page.request.get(new URL(sheet, base).href)).text();
      const woff = css.match(/format\(["']?woff["']?\)|url\([^)]*\.woff["']?\)/);
      if (woff)
        throw new Refused(
          `Home's stylesheet ${sheet} names a woff file (${woff[0]}): ship the face as woff2 alone, as the woff2-only plugin of vite.config.ts does`,
        );
    }
  },
} satisfies PageSpec;
