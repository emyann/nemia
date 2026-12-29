/**
 * The check of the built site (`built.ts`), which `npm run build` runs on what `astro build` wrote: it is made to refuse on a
 * fixture `dist/` here, since the build that proves it over the real site is the repository's own, run by a round's check and by
 * the landing, never by this file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { faultsOf, PAGES } from '../built.ts';
import { COUNTER } from '../src/analytics.ts';
import { REPOSITORY } from '../src/landing/copy.ts';
import { PICTURE } from '../src/share.ts';
import { partsListed } from '../src/views/parts.ts';
import { scratch } from 'test-kit/scratch';

/** The script that counts a page's visits, as the build writes it. */
const COUNTED = `<script defer src="${COUNTER.src}"></script>`;

/** Tags of a page's head, as the build writes them. */
const tagged = (tags: { property: string; content: string }[]) =>
  tags.map(({ property, content }) => `<meta property="${property}" content="${content}"/>`).join('');

/** What every page's head holds: the script that counts it and the picture it is shared with. */
const HEAD = `${COUNTED}${tagged(PICTURE)}`;

/** The tags of the home page's own. */
const OWN = tagged([
  { property: 'og:url', content: 'https://nemia.run/' },
  { property: 'og:type', content: 'website' },
  { property: 'og:site_name', content: 'Nemia' },
]);

/** The home page's sample run, at its gate. */
const RUN = '<div data-run data-state="gate"></div>';

/** The map page's link to a file it cites, as the build writes it. */
const LINKED = `<a href="${REPOSITORY}/blob/main/docs/architecture.md"><code>docs/architecture.md</code></a>`;

/** The parts of the catalog, as the page that draws them is asked for. */
const PARTS = partsListed(path.join(import.meta.dirname, '..', '..', '..'));

/** A part drawn beside its JSON, as the build writes it: `shown` is what the drawing holds. */
const drawing = (part: string, shown = `<p>${part}</p>`) =>
  `<figure class="drawn" data-drawn="${part}"><div class="beside"><div class="parts" data-parts><p class="said">Read</p>${shown}</div><div class="written">{}</div></div></figure>`;

/** The words four pages are asked for. */
const WORDS: Record<string, string> = {
  'view-catalog': PARTS.map((part) => drawing(part)).join(''),
  cli: '<h2 id="nemia-start">nemia start</h2>',
  database: 'effect_sql_migrations',
  map: LINKED,
};

/** A built page holding `figures`, each the words of one SVG. */
const page = (figures: string[], text = '') =>
  `<html><head>${HEAD}</head><body>${text}${figures.map((words) => `<svg viewBox="0 0 10 10"><title>${words}</title></svg>`).join('')}</body></html>`;

/**
 * A fixture `dist/` as the build writes it: every page, the lifecycle on the runtime's, Nemia's machine on hers, a proposal's on its,
 * the models on theirs, a sequence, and beside them the 404, a redirect, the shared picture, the sitemap and `robots.txt`.
 */
const built = (figuresOf: Record<string, string[]> = {}) => {
  const dist = scratch('docs-built-');
  const drawn: Record<string, string[]> = {
    runtime: ['a task waits in input-required'],
    nemia: ['a folder is untrusted'],
    model: ['a task counts its AttemptNumber', 'a step counts its TryNumber'],
    'how-a-run-lives': ['a run files its first step'],
    proposals: ['a write refused midway'],
    ...figuresOf,
  };
  for (const name of PAGES) {
    fs.mkdirSync(path.join(dist, 'docs', name), { recursive: true });
    fs.writeFileSync(path.join(dist, 'docs', name, 'index.html'), page(drawn[name] ?? [], WORDS[name]));
  }
  fs.writeFileSync(path.join(dist, 'index.html'), `${HEAD}${OWN}${RUN}`);
  fs.writeFileSync(path.join(dist, '404.html'), page([]));
  fs.mkdirSync(path.join(dist, 'install'));
  fs.writeFileSync(path.join(dist, 'install', 'index.html'), `${tagged(PICTURE)}<body></body>`);
  for (const file of ['share.png', 'sitemap-index.xml']) fs.writeFileSync(path.join(dist, file), '');
  fs.writeFileSync(path.join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: https://nemia.run/sitemap-index.xml\n');
  return dist;
};

test('REFUSED: a page not built, one whose visits are not counted, a figure printing its style, a map with no link to the repository, a machine or a model lost and a machine on two pages', () => {
  assert.deepEqual(faultsOf(built()), [], 'the site as the build writes it');
  const whole = built();
  fs.rmSync(path.join(whole, 'docs', 'how-a-run-lives'), { recursive: true });
  fs.rmSync(path.join(whole, 'docs', 'glossary'), { recursive: true });
  assert.deepEqual(faultsOf(whole), ['these pages are not built: how-a-run-lives, glossary'], 'named in the sidebar’s order');
  assert.deepEqual(faultsOf(built({ runtime: [] })), ['the lifecycle is drawn on no page, not on runtime alone']);
  assert.deepEqual(
    faultsOf(built({ map: ['a task waits in input-required'] })),
    ['the lifecycle is drawn on map, runtime, not on runtime alone'],
    'a second home is refused as a lost one is',
  );
  assert.deepEqual(faultsOf(built({ nemia: ['a folder is trusted'] })), ["Nemia's machine is drawn on no page, not on nemia alone"]);
  assert.deepEqual(faultsOf(built({ 'how-a-run-lives': [] })), ['how a run lives draws no sequence']);
  assert.deepEqual(faultsOf(built({ proposals: [] })), ["a proposal's machine is drawn on no page, not on proposals alone"]);
  assert.deepEqual(faultsOf(built({ model: ['a task counts its AttemptNumber'] })), [
    "the orchestrator's model is drawn on no page, not on model alone",
  ]);
  const homeless = built();
  fs.rmSync(path.join(homeless, 'index.html'));
  assert.equal(faultsOf(homeless).length, 1, 'a site with no home page is named');
  const bare = built();
  fs.writeFileSync(path.join(bare, 'docs', 'database', 'index.html'), page([]));
  assert.equal(faultsOf(bare).length, 1, 'a database page with no tables is named');
  const unlisted = built();
  fs.writeFileSync(path.join(unlisted, 'docs', 'cli', 'index.html'), page([]));
  assert.equal(faultsOf(unlisted).length, 1, 'a commands page with no command is named');
  const unlinked = built();
  fs.writeFileSync(path.join(unlinked, 'docs', 'map', 'index.html'), page([], '<code>docs/architecture.md</code>'));
  assert.equal(faultsOf(unlinked).length, 1, 'a map page whose paths are no links is named');
  const uncounted = built();
  fs.writeFileSync(path.join(uncounted, 'index.html'), `${tagged(PICTURE)}${OWN}${RUN}`);
  assert.deepEqual(faultsOf(uncounted), ['no visit is counted on the home page: give its head the script of src/analytics.ts']);
  const styled = built();
  fs.writeFileSync(path.join(styled, 'docs', 'map', 'index.html'), `${HEAD}${LINKED}<figure set:html="<svg/>"></figure>`);
  assert.deepEqual(faultsOf(styled), ["a figure of map prints its style as an attribute: draw it through the site's stylesheet"]);
});

test('REFUSED: a page, a 404 or a redirect with no picture to share, two of them, one that is not built or has no alt text, a home page with no address, and a robots.txt that names no built sitemap', () => {
  const [picture, ...about] = PICTURE;
  assert.ok(picture);
  const faults = (file: string, text?: string) => {
    const dist = built();
    if (text === undefined) fs.rmSync(path.join(dist, file));
    else fs.writeFileSync(path.join(dist, file), text);
    return faultsOf(dist);
  };
  for (const [why, file, text] of [
    ['a 404 with no picture', '404.html', COUNTED],
    ['a redirect with no picture', 'install/index.html', '<body></body>'],
    ['a docs page with no picture', 'docs/install/index.html', COUNTED],
    ['a page with two pictures', '404.html', `${HEAD}${tagged([picture])}`],
    ['a picture that is not built', '404.html', tagged([{ ...picture, content: 'https://nemia.run/lost.png' }, ...about])],
    ['a picture with no alt text', '404.html', tagged(PICTURE.filter(({ property }) => property !== 'og:image:alt'))],
  ] as const) {
    const said = faults(file, text);
    assert.equal(said.length, 1, why);
    assert.ok(said[0]?.startsWith(file), `${why}: the page is named`);
  }
  assert.equal(faults('index.html', `${HEAD}${RUN}`).length, 1, 'a home page with no address, type or site name');
  assert.equal(faults('robots.txt').length, 1, 'no robots.txt');
  assert.equal(faults('robots.txt', 'User-agent: *\nAllow: /\n').length, 1, 'a robots.txt with no sitemap');
  assert.equal(faults('sitemap-index.xml').length, 1, 'a sitemap that is not built');
});

test('REFUSED: a home page that links to a page not built, or to an anchor its page does not hold', () => {
  const faults = (href: string) => {
    const dist = built();
    fs.appendFileSync(path.join(dist, 'index.html'), `<a class="more" href="${href}">More</a>`);
    return faultsOf(dist);
  };
  for (const landed of ['/docs/', '/docs/cli/', '/docs/cli/#nemia-start']) assert.deepEqual(faults(landed), [], landed);
  for (const lost of ['/docs/lost/', '/docs/lost/#nemia-start', '/docs/cli/#lost']) {
    const said = faults(lost);
    assert.equal(said.length, 1, lost);
    assert.ok(said[0]?.includes(lost), `${lost}: the link is named`);
  }
});

test('REFUSED: a part of the catalog not drawn or drawn empty, a page that draws none and loads what draws them, and a face given twice', () => {
  const faults = (name: string, text: string, css = '') => {
    const dist = built();
    fs.writeFileSync(path.join(dist, 'a.css'), css);
    fs.writeFileSync(path.join(dist, 'docs', name, 'index.html'), page([], `<link rel="stylesheet" href="/a.css">${text}`));
    return faultsOf(dist);
  };
  const all = PARTS.map((part) => drawing(part));
  const face = (weight: number) => `@font-face{font-family:Barlow;font-style:normal;font-weight:${weight};src:url(a.woff2)}`;
  const DRAWINGS = ':where([data-parts]) .flex{display:flex}';
  assert.deepEqual(faults('view-catalog', all.join(''), `${DRAWINGS}${face(400)}${face(500)}`), [], 'the page as the build writes it');
  for (const [why, text] of [
    ['a part not drawn', all.slice(1).join('')],
    ['a part drawn empty', [drawing(PARTS[0] ?? '', '<astro-island ssr><div></div></astro-island>'), ...all.slice(1)].join('')],
  ] as const) {
    const said = faults('view-catalog', text);
    assert.equal(said.length, 1, why);
    assert.ok(said[0]?.includes(` ${PARTS[0]}:`), `${why} is named: ${said[0]}`);
  }
  assert.deepEqual(faults('gates', drawing('gate')), [], 'a view drawn on another page');
  const hollow = faults('gates', `${drawing('closeout')}${drawing('gate', '<div></div>')}`);
  assert.equal(hollow.length, 1, 'a view drawn empty on another page');
  assert.ok(hollow[0]?.startsWith('gates draws gate '), `the page and the view are named: ${hollow[0]}`);
  for (const [why, text, css] of [
    ['the drawings’ sheet', '', DRAWINGS],
    ['a script of theirs', '<astro-island></astro-island>', ''],
    ['a face twice', '', `${face(400)}${face(400)}`],
  ] as const) {
    const said = faults('gates', text, css);
    assert.equal(said.length, 1, why);
    assert.ok(said[0]?.startsWith('gates '), `${why}: the page is named`);
  }
  assert.deepEqual(
    faults('gates', '', `h1:not(:where([data-parts] *)){color:red}${face(400)}`),
    [],
    'the site’s own sheet, which names them',
  );
});
