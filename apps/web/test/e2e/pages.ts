/**
 * The pages the e2e visits: every file in `pages/`, and nothing else. A page is a file `NNN-<name>.ts` whose default export is its
 * `PageSpec`, named `<name>`. They are visited in the order of their file names compared as plain strings — by the number, the same three
 * digits on every file, then by the name — never in the order the directory lists them. So adding a page is adding a file: two runs that
 * each add one touch no line in common, and merge. Two that pick the same number merge too, and are visited by name.
 *
 * A page reads only the seed and what it writes itself, and takes back what it wrote before it ends: each worker of a run seeds a store of
 * its own and visits its share of the pages in this order (workers.ts), and a run of some pages visits those alone. A new page's number
 * says where it goes, and the numbers go in tens to leave room.
 *
 * Beside the pages, `pages/NAMES` says which pages there are, a name a line, in no order that matters. The directory alone cannot tell a
 * page deleted by mistake from one never written, so the load refuses a page with no line and a line with no page. The file is merged by
 * union (`.gitattributes`): two runs that each add a page and its line merge.
 *
 * Which of them a run visits, in which themes, and which it pictures, is its plan (`planOf`), read from its command line.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ThemesOf } from '../../contracts/page-themes.contract.ts';
import type { PageSpec, Theme } from './visit.ts';

export const PAGES_DIR = path.join(import.meta.dirname, 'pages');

/** The file in `pages/` that says which pages there are. */
export const NAMES = 'NAMES';

/** A page's file name: three digits, a dash, and the page's name — what its screenshots are called. */
const PAGE_FILE = /^(\d{3})-([a-z0-9]+(?:-[a-z0-9]+)*)\.ts$/;

/** The order the pages are visited in: their file names, compared as plain strings. */
export const orderOf = (names: readonly string[]) => [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) satisfies string[];

/**
 * The pages shard `i` of `of` visits, `i` 1-based: dealt round-robin in the pages' own order, so neighbouring pages — which a number in
 * tens puts near each other, and which tend to cost alike — land in different shards and the slow ones spread. The shards together are
 * the pages, each once, in their order, and no two differ by more than one page. Pure: `e2e-pages.test.ts` holds it over the pages there
 * are.
 */
export const shardOf = <P>(pages: readonly P[], i: number, of: number) => pages.filter((_, at) => at % of === i - 1) satisfies P[];

/** The page a file is: its name without its number. */
const nameOf = (file: string) => PAGE_FILE.exec(file)![2];

/** Why the runner refused its command line or its page folder: the case, which a caller tells it by, never its words. */
export type PagesRefusal =
  | 'NoNamesFile'
  | 'Strays'
  | 'Unlisted'
  | 'Missing'
  | 'NoPageSpec'
  | 'MisNamed'
  | 'Twice'
  | 'NoPages'
  | 'UnknownFlag'
  | 'ShardWithoutOf'
  | 'OfWithoutShard'
  | 'ShardPastOf'
  | 'OfPastPages'
  | 'LookWithShard'
  | 'LookWithoutPages'
  | 'ContrastWithoutPhotos'
  | 'LightWithoutPhotos'
  | 'ShardWithPages'
  | 'UnknownPage'
  | 'NotWhole'
  | 'NoPageNamed';

/** The runner refused its command line or its page folder: `reason` is the case and `names` the pages, files or flags it is about. */
export class PagesRefused extends Error {
  readonly reason: PagesRefusal;
  readonly names: readonly string[];
  /**
   * @param message What the runner says, with the fix.
   * @param reason The case refused.
   * @param names The pages, files or flags the refusal is about; none where it is about none.
   */
  constructor(message: string, reason: PagesRefusal, names: readonly string[] = []) {
    super(message);
    this.reason = reason;
    this.names = names;
  }
}

/** The pages `dir`'s NAMES says there are: its lines, trimmed, the blank ones left out. */
export function namesIn(dir = PAGES_DIR) {
  const file = path.join(dir, NAMES);
  if (!fs.existsSync(file))
    throw new PagesRefused(
      `${file} is not there, and it says which pages the e2e visits: write it, the name of each page on a line of its own.`,
      'NoNamesFile',
      [],
    );
  return new Set(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  ) satisfies Set<string>;
}

/**
 * The page files in `dir`, in the order they are visited. Refuses anything else there but NAMES — a helper, a page without its number, a
 * folder or a link — since the runner would never visit it: a page that is not visited checks nothing, and says nothing about it. And
 * refuses when the pages and NAMES differ either way. `list` is how the directory is read, for a test to hand it one that lists its files
 * in an order of its own.
 */
export function pageFiles(dir = PAGES_DIR, list: (dir: string) => fs.Dirent[] = (d) => fs.readdirSync(d, { withFileTypes: true })) {
  const entries = list(dir).filter((entry) => !(entry.name === NAMES && entry.isFile()));
  const strays = entries.filter((entry) => !entry.isFile() || !PAGE_FILE.test(entry.name)).map((entry) => entry.name);
  if (strays.length) {
    throw new PagesRefused(
      `${dir} holds only pages, each a file NNN-<name>.ts, and ${NAMES}, and the e2e would never visit ${orderOf(strays).join(', ')}. ` +
        'Name a page for its place and its name (250-<name>.ts); put a helper beside pages.ts (board.ts, canvas.ts), not in pages/.',
      'Strays',
      orderOf(strays),
    );
  }
  const files = orderOf(entries.map((entry) => entry.name));
  const names = namesIn(dir);
  const unlisted = files.filter((file) => !names.has(nameOf(file)));
  if (unlisted.length) {
    throw new PagesRefused(
      `${unlisted.join(', ')} ${unlisted.length > 1 ? 'are pages' : 'is a page'} ${path.join(dir, NAMES)} does not name: ` +
        `add a line for each (${unlisted.map(nameOf).join(', ')}), or the e2e cannot tell it went missing.`,
      'Unlisted',
      unlisted,
    );
  }
  const pages = new Set(files.map(nameOf));
  const missing = [...names].filter((name) => !pages.has(name)).sort();
  if (missing.length) {
    throw new PagesRefused(
      `${path.join(dir, NAMES)} names ${missing.join(', ')}, and ${dir} has no page file for ${missing.length > 1 ? 'them' : 'it'}, ` +
        'so the e2e would not visit it: restore the file (NNN-<name>.ts, from git), or, if the page was deleted on purpose, delete its line from NAMES.',
      'Missing',
      missing,
    );
  }
  return files satisfies string[];
}

const isPageSpec = (spec: unknown): spec is PageSpec =>
  typeof spec === 'object' &&
  spec !== null &&
  typeof (spec as PageSpec).name === 'string' &&
  typeof (spec as PageSpec).route === 'string' &&
  typeof (spec as PageSpec).expect === 'function';

/** Every page in `dir`, in the order they are visited, each once. */
export async function loadPages(dir = PAGES_DIR) {
  const pages: PageSpec[] = [];
  const from = new Map<string, string>();
  for (const file of pageFiles(dir)) {
    const { default: spec } = (await import(pathToFileURL(path.join(dir, file)).href)) as { default?: unknown };
    if (!isPageSpec(spec))
      throw new PagesRefused(`${file} default-exports its page: export default { name, route, expect } satisfies PageSpec.`, 'NoPageSpec', [
        file,
      ]);
    const name = nameOf(file);
    if (spec.name !== name)
      throw new PagesRefused(
        `${file} is the ${name} page, which its screenshots are named for, and it says it is ${spec.name}: make the two the same.`,
        'MisNamed',
        [file],
      );
    const other = from.get(spec.name);
    if (other)
      throw new PagesRefused(
        `${other} and ${file} are both the ${spec.name} page, which would be visited twice and photographed over itself: rename one.`,
        'Twice',
        [other, file],
      );
    from.set(spec.name, file);
    pages.push(spec);
  }
  if (!pages.length)
    throw new PagesRefused(`${dir} has no page in it, and an e2e that visits nothing passes: put the pages back.`, 'NoPages', []);
  return pages;
}

/**
 * The themes a run visits its pages in, dark last: light first where `--light` or `--contrast` asks for it, never by `--photos` alone.
 * @param asked What the command line asked: pictures, light pictures besides, the contrast's measure.
 */
export const themesOf: ThemesOf = (asked) => (asked.light || asked.contrast ? ['light', 'dark'] : ['dark']);

/** What `planOf` plans: the pages to visit, the themes, which pages are pictured, and how the run is cut. */
type Plan<P> = {
  visit: P[];
  themes: Theme[];
  pictured: (name: string) => boolean;
  photos: boolean;
  light: boolean;
  measured: boolean;
  workers?: number;
  whole: boolean;
  look: boolean;
  stories: boolean;
  built: boolean;
};

/**
 * What a run of the e2e does, read from its command line: the pages it `visit`s, in their order; the `themes` it visits them in; whether a
 * page is `pictured`; whether it asked for `photos` and for `light`, which run.ts hands its workers; how many `workers` it asks for, if
 * it does; and whether it is `whole` — every page, in the dark theme alone, whose own time is said past a step's tool (`pastTool`,
 * timing.ts). With no flag, every page in the dark theme, pictured by none:
 * the assertions alone. `--photos` pictures each page visited, in the dark theme alone; `--light`, with `--photos`, visits light first
 * and pictures it too, and is refused without it (`themesOf`); `--pages <name,…>` visits only the pages
 * named, in the order of the pages, and with `--photos` pictures them; `--contrast`, with `--photos`, has each picture's text pairs
 * `measured` beside it (contrast.ts), in both themes, light then dark, and is refused without it; `--workers <n>` sets how many workers
 * visit them; and `--shard <i> --of <n>` visits shard `i` of `n`, dealt from the pages that exist (`shardOf`), and is no whole run
 * either. Refuses a flag it does not know, a name that is no page (listing the pages there are), `--pages` with no name after it,
 * `--workers` with no whole number of one or more, one of `--shard` and `--of` without the other, `--shard` with `--pages`, a shard
 * past the shards there are, and an `--of` past the pages there are. `--built` says the build of these sources is in `dist/` already
 * (`built`), handed over by CI's `build` job, so the run refuses another rather than build its own (`takes`, built.ts).
 *
 * Whether it runs the `look`'s browser tests (`test/e2e/*.test.ts`, `LOOK_TESTS` in look.ts), before it builds anything: with `--look`, or
 * with no selector at all (`--pages`, `--shard`, `--look`), the whole e2e. `--look` alone visits no page and is no whole run; `--look
 * --pages <name,…>` runs both. Refuses `--look` with `--shard`, since the look runs once per push (CI's `e2e-look` job) and not once per
 * shard, and `--look` with no `--pages` beside `--photos`, `--contrast`, `--workers` or `--built`, which are about pages it would not
 * visit. Whether it runs every story after the look's tests (`stories`, `npm run stories`): in the whole e2e alone, `--photos` and its
 * kin included, never under `--look`, since CI runs the stories in a job of their own (`e2e-stories`) beside the look's (`e2e-look`).
 */
export function planOf<P extends { name: string }>(argv: readonly string[], pages: readonly P[]) {
  let look = false;
  let photos = false;
  let light = false;
  let measured = false;
  let named: string[] | undefined;
  let workers: number | undefined;
  let shard: number | undefined;
  let of: number | undefined;
  let built = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--look') look = true;
    else if (argv[i] === '--photos') photos = true;
    else if (argv[i] === '--light') light = true;
    else if (argv[i] === '--contrast') measured = true;
    else if (argv[i] === '--built') built = true;
    else if (argv[i] === '--pages') named = namesAfter(argv[++i]);
    else if (argv[i] === '--workers') workers = workersAfter(argv[++i]);
    else if (argv[i] === '--shard') shard = wholeAfter('--shard', 'the whole number of one shard', argv[++i]);
    else if (argv[i] === '--of') of = wholeAfter('--of', 'the whole number of shards', argv[++i]);
    else
      throw new PagesRefused(
        `the e2e takes --look, --photos, --light, --contrast, --pages <name,…>, --workers <n>, --built and --shard <i> --of <n>, not ${argv[i]}: ` +
          'npm run e2e -- --photos --pages <name,…>',
        'UnknownFlag',
        [argv[i]],
      );
  }
  if (shard !== undefined && of === undefined)
    throw new PagesRefused(
      `--shard ${shard} says which shard to visit, and --of says how many shards there are: give both (--shard ${shard} --of 4)`,
      'ShardWithoutOf',
      [],
    );
  if (of !== undefined && shard === undefined)
    throw new PagesRefused(
      `--of ${of} says how many shards there are, and --shard says which of them to visit: give both (--shard 1 --of ${of})`,
      'OfWithoutShard',
      [],
    );
  if (shard !== undefined && of !== undefined) {
    if (shard > of)
      throw new PagesRefused(
        `--shard ${shard} is no shard of ${of}: name a shard from 1 to ${of} (--shard 1 --of ${of})`,
        'ShardPastOf',
        [],
      );
    if (of > pages.length)
      throw new PagesRefused(
        `--of ${of} asks for more shards than the e2e has pages (${pages.length}), and a shard of them would visit nothing: ` +
          `give --of ${pages.length} at most`,
        'OfPastPages',
        [],
      );
  }
  if (look && shard !== undefined)
    throw new PagesRefused(
      "--look runs the look's tests once, and a shard is one of several runs of the pages: run them apart " +
        '(npm run e2e -- --look, and npm run e2e -- --shard 1 --of 4)',
      'LookWithShard',
      [],
    );
  if (look && !named && (photos || light || measured || built || workers !== undefined))
    throw new PagesRefused(
      '--photos, --light, --contrast, --workers and --built are about the pages a run visits, and --look alone visits none: name them ' +
        '(npm run e2e -- --look --pages <name,…> --photos)',
      'LookWithoutPages',
      [],
    );
  if (measured && !photos)
    throw new PagesRefused(
      '--contrast measures what is pictured, and nothing is without --photos: npm run e2e -- --photos --contrast',
      'ContrastWithoutPhotos',
      [],
    );
  if (light && !photos)
    throw new PagesRefused(
      '--light pictures the pages in the light theme too, and nothing is pictured without --photos: npm run e2e -- --photos --light',
      'LightWithoutPhotos',
      [],
    );
  const themes: Theme[] = [...themesOf({ photos, light, contrast: measured })];
  if (shard !== undefined && of !== undefined) {
    if (named)
      throw new PagesRefused(
        '--shard deals the pages itself and --pages names them: give one of the two, not both (--shard 1 --of 4)',
        'ShardWithPages',
        [],
      );
    return {
      visit: shardOf(pages, shard, of),
      themes,
      pictured: (name) => photos && name !== '',
      photos,
      light,
      measured,
      workers,
      whole: false,
      look: false,
      stories: false,
      built,
    } satisfies Plan<P>;
  }
  if (look && !named)
    return {
      visit: [],
      themes,
      pictured: () => false,
      photos,
      light,
      measured,
      workers,
      whole: false,
      look,
      stories: false,
      built,
    } satisfies Plan<P>;
  if (!named)
    return {
      visit: [...pages],
      themes,
      pictured: () => photos,
      photos,
      light,
      measured,
      workers,
      whole: !photos,
      look: true,
      stories: true,
      built,
    } satisfies Plan<P>;
  const all = pages.map((p) => p.name);
  const unknown = named.filter((name) => !all.includes(name));
  if (unknown.length)
    throw new PagesRefused(
      `the e2e has no page ${unknown.join(', ')}: name pages there are, as pages/NAMES lists them: ${all.join(', ')}`,
      'UnknownPage',
      unknown,
    );
  const chosen = new Set(named);
  return {
    visit: pages.filter((p) => chosen.has(p.name)),
    themes,
    pictured: (name) => photos && chosen.has(name),
    photos,
    light,
    measured,
    workers,
    whole: false,
    look,
    stories: false,
    built,
  } satisfies Plan<P>;
}

/** The number `--workers` is given: a whole number, one or more; refuses anything else, and a flag in its place. */
function workersAfter(arg: string | undefined) {
  const n = Number(arg);
  if (!arg || !/^\d+$/.test(arg) || n < 1)
    throw new PagesRefused(`--workers takes a whole number of workers, one or more (--workers 4), not ${arg ?? 'nothing'}`, 'NotWhole', [
      '--workers',
    ]);
  return n;
}

/** The whole number of one or more a flag is given; refuses anything else, and a flag in its place. `what` names what the number is. */
function wholeAfter(flag: string, what: string, arg: string | undefined) {
  const n = Number(arg);
  if (!arg || !/^\d+$/.test(arg) || n < 1)
    throw new PagesRefused(`${flag} takes ${what}, one or more (--shard 1 --of 4), not ${arg ?? 'nothing'}`, 'NotWhole', [flag]);
  return n;
}

/** The page names `--pages` is given, comma-separated; refuses none, and a flag in their place. */
function namesAfter(arg: string | undefined) {
  const names = (arg?.startsWith('--') ? '' : (arg ?? ''))
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  if (!names.length)
    throw new PagesRefused(
      '--pages names no page: give it the pages to visit, separated by commas (--pages factory,runs)',
      'NoPageNamed',
      [],
    );
  return names satisfies string[];
}
