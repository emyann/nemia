import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { PageSpec } from '../visit.ts';
import { Refused } from '../checks.ts';
import { wronglyHeld } from '../firstLoad.ts';
import { REPO, WEB } from '../world.ts';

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

/** The scripts the board was built into, each its name and its text. */
const scriptsBuilt = () => {
  const assets = path.join(WEB, 'dist', 'assets');
  return readdirSync(assets)
    .filter((name) => name.endsWith('.js'))
    .map((name) => ({ name, text: readFileSync(path.join(assets, name), 'utf8') }));
};

/** The name of a built chunk's file, its hash cut off: `StepPart` for `/assets/StepPart-Dw1ogd47.js`. */
const chunkOf = (href: string) => (href.split('/').pop() ?? '').replace(/-[\w-]{8}\.js$/, '');

export default {
  /**
   * Home's first load, as the built board serves it: its `index.html` and the stylesheet it links. It preloads none of the run page's parts
   * (a step's part, the fixes of what blocks one, its packet chip, Markdown, the step's bar, the start form, her chat, the file
   * viewer, Motion's features, the markdown editor), which load where a person opens them, and its stylesheet names no woff file, each
   * font face being shipped as woff2 alone. Nor do its scripts hold what another page or a press draws, nor what the
   * build leaves out, each read by its words (`firstLoad.ts`).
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
    const held = wronglyHeld(scriptsBuilt(), new Set(hrefs.map((href) => href.split('/').pop() ?? '')), (file) =>
      readFileSync(path.join(REPO, file), 'utf8'),
    );
    if (held !== undefined) throw new Refused(held);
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
