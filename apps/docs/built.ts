/**
 * What the built site must hold, read from the build that `npm run build` writes, so nothing builds the site a second time to
 * assert it: every page of the sidebar is built, no figure prints its style as an attribute, how a run lives draws its sequence,
 * and each code-drawn diagram has one home — the lifecycle the runtime's page, Nemia's machine hers, and the two layers' models the
 * model's page. The commands page lists the CLI's verbs. The map page links the paths it cites to the repository. Every page carries
 * the script that counts its visits, and every HTML file, the 404 and the redirects included, the picture its link is shared with.
 * `robots.txt` names the sitemap. The home page is built too, its sample run at its gate, which a reader with no script answers
 * nothing but reads whole, and each of its links into the docs lands: the links validator reads the docs' own pages alone.
 *
 * The view catalog page draws every part of the catalog; no page draws a view that shows nothing; a page that draws none loads neither
 * the drawings' sheet nor a script of theirs; and no page is given one face twice.
 *
 * Run as `node built.ts [dist]` after `astro build`, it names each fault and exits 1; `faultsOf` is what
 * `test/built.test.ts` makes refuse.
 */
import fs from 'node:fs';
import path from 'node:path';
import { COUNTER } from './src/analytics.ts';
import { REPOSITORY } from './src/landing/copy.ts';
import { PICTURE } from './src/share.ts';
import { SIDEBAR } from './src/sidebar.ts';
import { partsListed } from './src/views/parts.ts';

/** The page that draws the catalog. */
const DRAWS = 'view-catalog';

/** The repository's root, where the catalog is read. */
const ROOT = path.join(import.meta.dirname, '..', '..');

/**
 * The site's pages, in the sidebar's order (`src/sidebar.ts`): each built as its own `index.html`, by its path under `/docs/` with no slash
 * around it.
 */
export const PAGES = SIDEBAR.flatMap((entry) => entry.items ?? [entry]).map(({ link }) => link.slice('/docs/'.length, -1));

/** The SVGs of a built page. */
const svgsOf = (html: string) => html.match(/<svg[\s\S]*?<\/svg>/g) ?? [];

/** A page as a person says it: the docs' first page by its path. */
const said = (page: string) => page || '/docs/';

/** What each `property` tag of a built page holds, in the page's order. */
const heldBy = (html: string, property: string) =>
  [...html.matchAll(/<meta property="([^"]*)" content="([^"]*)"/g)].filter((tag) => tag[1] === property).map((tag) => tag[2] ?? '');

/** Whether an address of the site names a file of its build. */
const isBuilt = (dist: string, address: string) => URL.canParse(address) && fs.existsSync(path.join(dist, new URL(address).pathname));

/** What is wrong with how the built site is shared and crawled: a page's picture, the home page's own tags, `robots.txt`. */
const unshared = (dist: string) => {
  const bare = fs
    .readdirSync(dist, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .filter((file) => {
      const html = fs.readFileSync(path.join(dist, file), 'utf8');
      const pictures = heldBy(html, 'og:image');
      return !pictures.every((picture) => isBuilt(dist, picture)) || PICTURE.some(({ property }) => heldBy(html, property).length !== 1);
    })
    .sort();
  const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const unsaid = ['og:url', 'og:type', 'og:site_name'].filter((property) => heldBy(home, property).length !== 1);
  const robots = path.join(dist, 'robots.txt');
  const sitemap = fs.existsSync(robots) ? /^Sitemap: (\S+)$/m.exec(fs.readFileSync(robots, 'utf8'))?.[1] : undefined;
  return [
    ...(bare.length === 0
      ? []
      : [`${bare.join(', ')} does not declare one built picture, its size and its alt text: give its head the tags of src/share.ts`]),
    ...(unsaid.length === 0 ? [] : [`the home page does not declare ${unsaid.join(', ')} once: write it in src/pages/index.astro`]),
    ...(sitemap !== undefined && isBuilt(dist, sitemap)
      ? []
      : ['robots.txt names no built sitemap: write its Sitemap line in public/robots.txt']),
  ];
};

/** The words a drawing of `view` shows its reader on a built page; none where the page does not draw it, or draws nothing. */
const drawnWords = (html: string, view: string) => {
  const figure = html.split(` data-drawn="${view}"`)[1]?.split('</figure>')[0] ?? '';
  const drawing = figure.split(/ data-parts\b/)[1]?.split(' class="written')[0] ?? '';
  return drawing
    .slice(drawing.indexOf('>') + 1)
    .replace(/<p class="said[\s\S]*?<\/p>|<(script|style)\b[\s\S]*?<\/\1>|<[^>]*(?:>|$)/g, ' ')
    .trim();
};

/** The CSS a built page loads or holds. */
const sheetsOf = (dist: string, html: string) =>
  [
    ...[...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map((link) => {
      const file = path.join(dist, /href="([^"?]+)/.exec(link[0])?.[1] ?? '');
      return fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, 'utf8') : '';
    }),
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((style) => style[1] ?? ''),
  ].join('\n');

/** Each face a page's CSS declares more than once: its family, weight, style and characters. */
const facesTwice = (css: string) => {
  const said = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((face) =>
    ['font-family', 'font-weight', 'font-style', 'unicode-range']
      .map(
        (key) =>
          new RegExp(`${key}:\\s*([^;]+)`)
            .exec(face[1] ?? '')?.[1]
            ?.replace(/["']/g, '')
            .trim() ?? '',
      )
      .join(' '),
  );
  return [...new Set(said.filter((face, at) => said.indexOf(face) !== at))];
};

/** What the pages draw of a closeout and must not, or do not and must. */
const undrawn = (dist: string, pages: ReadonlyMap<string, string>) => {
  const drawing = pages.get(DRAWS) ?? '';
  const parts = partsListed(ROOT);
  const missing = parts.filter((part) => drawnWords(drawing, part) === '');
  return [
    ...(missing.length === 0
      ? []
      : [
          `${DRAWS} does not draw ${missing.join(', ')}: end its \`generated\` fence with \`drawn\`, and give each an example that shows something`,
        ]),
    ...[...pages].flatMap(([page, html]) => {
      const css = sheetsOf(dist, html);
      const faces = facesTwice(css);
      const empty = [...html.matchAll(/ data-drawn="([^"]*)"/g)]
        .map((figure) => figure[1] ?? '')
        .filter((view) => !(page === DRAWS && parts.includes(view)) && drawnWords(html, view) === '');
      return [
        ...(empty.length === 0
          ? []
          : [`${page} draws ${empty.join(', ')} with nothing to read: give each an output that shows something, in src/views`]),
        ...(!html.includes(' data-parts') && (css.includes(':where([data-parts])') || html.includes('<astro-island'))
          ? [`${page} draws no part of a closeout and loads what draws them: import src/views/Drawn.astro on the pages that use it alone`]
          : []),
        ...(faces.length === 0
          ? []
          : [
              `${page} is given a face twice (${faces.join('; ')}): import each in src/styles/board.css or in src/views/views.css, not in both`,
            ]),
      ];
    }),
  ];
};

/** The links of a built page into the docs that land nowhere: on no built page, or on an anchor their page does not hold. */
const lostLinks = (dist: string, html: string) =>
  [...new Set([...html.matchAll(/href="(\/docs\/[^"]*)"/g)].map((link) => link[1] ?? ''))].filter((href) => {
    const { pathname, hash } = new URL(href, 'https://nemia.run');
    const page = path.join(dist, pathname, 'index.html');
    return !fs.existsSync(page) || (hash !== '' && !fs.readFileSync(page, 'utf8').includes(` id="${decodeURIComponent(hash.slice(1))}"`));
  });

/**
 * What the site built into `dist` is wrong about, each fault worded with its fix, or nothing: a page not built, a figure whose
 * style is printed as an attribute, a missing sequence, a map with no link to the repository, a page shared with no picture,
 * a link of the home page that lands nowhere, a part of a closeout not drawn or one loaded where none is, a face given twice,
 * and a code-drawn diagram drawn on other than its one page.
 */
export const faultsOf = (dist: string) => {
  const unbuilt = PAGES.filter((page) => !fs.existsSync(path.join(dist, 'docs', page, 'index.html')));
  if (unbuilt.length > 0) return [`these pages are not built: ${unbuilt.map(said).join(', ')}`];
  const home = path.join(dist, 'index.html');
  if (!fs.existsSync(home) || !fs.readFileSync(home, 'utf8').includes('data-state="gate"'))
    return ['the home page is not built with its sample run at its gate: write it in src/pages/index.astro'];
  const html = new Map(PAGES.map((page) => [page, fs.readFileSync(path.join(dist, 'docs', page, 'index.html'), 'utf8')]));
  const figures = (page: string) => svgsOf(html.get(page) ?? '');
  const homeOf = (word: string, home: string, machine: string) => {
    const drawn = PAGES.filter((page) => figures(page).some((svg) => svg.includes(word)));
    return drawn.length === 1 && drawn[0] === home
      ? []
      : [`${machine} is drawn on ${drawn.map(said).join(', ') || 'no page'}, not on ${said(home)} alone`];
  };
  const everyPage = [
    ['the home page', fs.readFileSync(home, 'utf8')] as const,
    ...PAGES.map((page) => [said(page), html.get(page) ?? ''] as const),
  ];
  const uncounted = everyPage.filter(([, text]) => !text.includes(COUNTER.src)).map(([page]) => page);
  const lost = lostLinks(dist, fs.readFileSync(home, 'utf8'));
  return [
    ...(lost.length === 0
      ? []
      : [
          `the home page links to ${lost.join(', ')}, which is no built page or anchor: correct it in src/pages/index.astro or src/landing/copy.ts`,
        ]),
    ...(uncounted.length === 0 ? [] : [`no visit is counted on ${uncounted.join(', ')}: give its head the script of src/analytics.ts`]),
    ...unshared(dist),
    ...undrawn(dist, new Map(everyPage)),
    ...PAGES.filter((page) => (html.get(page) ?? '').includes('set:html')).map(
      (page) => `a figure of ${said(page)} prints its style as an attribute: draw it through the site's stylesheet`,
    ),
    ...((html.get('database') ?? '').includes('effect_sql_migrations')
      ? []
      : [
          'the database page lists no tables: write packages/agent-orchestrator/docs/database.md again with `node packages/agent-orchestrator/test/database-schema.ts`',
        ]),
    ...((html.get('cli') ?? '').includes('id="nemia-start"')
      ? []
      : [
          'the commands page lists no commands: write packages/agent-orchestrator/docs/cli.md again with `node packages/agent-orchestrator/test/cli-reference.ts`',
        ]),
    ...((html.get('map') ?? '').includes(`href="${REPOSITORY}/blob/main/docs/architecture.md"`)
      ? []
      : ['the map page links no path of the repository: list remarkRepoPaths last in the remarkPlugins of astro.config.mjs']),
    ...(figures('how-a-run-lives').length > 0 ? [] : ['how a run lives draws no sequence']),
    ...homeOf('input-required', 'runtime', 'the lifecycle'),
    ...homeOf('untrusted', 'nemia', "Nemia's machine"),
    ...homeOf('refused midway', 'proposals', "a proposal's machine"),
    ...homeOf('AttemptNumber', 'model', "the runtime's model"),
    ...homeOf('TryNumber', 'model', "the orchestrator's model"),
  ];
};

if (import.meta.filename === process.argv[1]) {
  const dist = path.resolve(process.argv[2] ?? 'dist');
  const faults = faultsOf(dist);
  if (faults.length > 0) {
    console.error(`the site built into ${dist} is wrong:\n${faults.map((fault) => `  ${fault}`).join('\n')}`);
    process.exit(1);
  }
}
