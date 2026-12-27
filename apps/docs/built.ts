/**
 * What the built site must hold, read from the build that `npm run build` writes, so nothing builds the site a second time to
 * assert it: every page of the sidebar is built, no figure prints its style as an attribute, how a run lives draws its sequence,
 * and each code-drawn diagram has one home — the lifecycle the runtime's page, Nemia's machine hers, and the two layers' models the
 * model's page. The commands page lists the CLI's verbs. The map page links the paths it cites to the repository. Every page carries
 * the script that counts its visits. The home page is built too, its sample run at its gate, which a reader with no script answers
 * nothing but reads whole.
 *
 * Run as `node built.ts [dist]` after `astro build`, it names each fault and exits 1; `faultsOf` is what
 * `test/built.test.ts` makes refuse.
 */
import fs from 'node:fs';
import path from 'node:path';
import { COUNTER } from './src/analytics.ts';
import { REPOSITORY } from './src/landing/copy.ts';
import { SIDEBAR } from './src/sidebar.ts';

/**
 * The site's pages, in the sidebar's order (`src/sidebar.ts`): each built as its own `index.html`, by its path under `/docs/` with no slash
 * around it.
 */
export const PAGES = SIDEBAR.flatMap((entry) => entry.items ?? [entry]).map(({ link }) => link.slice('/docs/'.length, -1));

/** The SVGs of a built page. */
const svgsOf = (html: string) => html.match(/<svg[\s\S]*?<\/svg>/g) ?? [];

/** A page as a person says it: the docs' first page by its path. */
const said = (page: string) => page || '/docs/';

/**
 * What the site built into `dist` is wrong about, each fault worded with its fix, or nothing: a page not built, a figure whose
 * style is printed as an attribute, a missing sequence, a map with no link to the repository,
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
  const uncounted = [
    ['the home page', fs.readFileSync(home, 'utf8')] as const,
    ...PAGES.map((page) => [said(page), html.get(page) ?? ''] as const),
  ]
    .filter(([, text]) => !text.includes(COUNTER.src))
    .map(([page]) => page);
  return [
    ...(uncounted.length === 0 ? [] : [`no visit is counted on ${uncounted.join(', ')}: give its head the script of src/analytics.ts`]),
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
