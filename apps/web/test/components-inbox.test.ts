/**
 * The board's inbox components (`src/components/inbox/`), rendered to markup as a server renders them: what a
 * person is shown, without a browser.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one. Registered before
 * the components are imported, so every import of one below is dynamic. `npm run e2e` looks at the same components on the pages.
 */
/**
 * The board's components, rendered to markup as a server renders them: what a person is shown, without a browser.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one. Registered before
 * the components are imported, so every import of one below is dynamic. `npm run e2e` looks at the same components on the pages.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import './tsx.ts';
import { inboxCard, LISTED, routedWith, STORE_ANSWER, textsOf } from './markup.fixture.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { instantWords } = await import('../src/lib/instant.ts');

test("REFUSED: a queued card's last try says when as the board writes an instant, its date before its time on another day", async () => {
  const { Tried } = await import('../src/components/inbox/InboxParts.tsx');
  const tried = { at: new Date(Date.now() - 3 * 24 * 60 * 60_000).toISOString(), refused: true, why: 'no such workflow', repo: '/r' };
  const entry = { repo: '/r', factory: null, error: null, tried };
  const html = renderToStaticMarkup(createElement(Tried, { entry: entry as never }));
  const words = instantWords(new Date(tried.at), new Date());
  assert.ok(textsOf(html).join(' ').startsWith(`Not started at ${words}: no such workflow.`), html);
  assert.match(words, /^\d{1,2} [A-Z][a-z]{2} (\d{4}, )?\d{1,2}:\d\d [AP]M$/, 'three days ago is another day: never its time alone');
});

/** `LISTED` with the factory `pair` wiring `dev` to `wired`, the folder name of one of its repositories, or to none. */
const pairWired = (wired: string | null) =>
  LISTED.map((f) =>
    f.name === 'pair'
      ? {
          ...f,
          workflowRepos: wired === null ? {} : { dev: wired },
          commands: { ...f.commands, attach: 'nemia edit factories/pair' },
        }
      : f,
  );

test("a card's start in a factory of two repositories shows the one its wiring gives the card's workflow, never a Repository list", async () => {
  const { FactoryCardStart } = await import('../src/components/factory/FactoryCardStart.tsx');
  const card = inboxCard({ factory: 'pair', workflow: 'dev', repo: '/r/a' });
  const start = (wired: string | null) =>
    routedWith(createElement(FactoryCardStart, { entry: card, onStarted: () => {}, onRefused: () => {} }), [
      [['factories'], pairWired(wired)],
      STORE_ANSWER,
    ]);
  const wired = await start('b');
  assert.match(wired, /<option value="dev" selected="">dev<\/option>/, "preset to the card's workflow, among those the factory offers");
  assert.match(wired, /data-factory-repo="true"[^>]*>\/r\/b<\/p>/, "the wired one, not the card's retired repo:");
  assert.doesNotMatch(wired, />Repository<\/label>|<option value="\/r\/a">/, 'no repository picker');
  const unwired = await start(null);
  assert.match(unwired, /data-unwired="unwired"/);
  assert.match(unwired, /nemia edit factories\/pair \(workflowRepos\.dev: one of a, b\)/, 'naming the attach that wires it');
  assert.doesNotMatch(unwired, /data-factory-repo|>Repository<\/label>/, 'and no repository to start on, nor to pick');
});

test("the list's row of a card filed without a label its factory requires names what is missing, and no other row does", async () => {
  const { InboxList } = await import('../src/components/inbox/InboxCard.tsx');
  const entries = [
    inboxCard({
      name: 'lacks-two',
      file: 'lacks-two.md',
      labelsMissing: [
        { key: 'team', takes: ['core'] },
        { key: 'area', takes: [] },
      ],
    }),
    inboxCard({ name: 'lacks-none', file: 'lacks-none.md' }),
  ];
  const html = await routedWith(createElement(InboxList, { entries }), [[['factories'], LISTED], STORE_ANSWER]);
  const rows = Object.fromEntries([...html.matchAll(/<tr\b[^>]*data-card="([^"]+)"[\s\S]*?<\/tr>/g)].map(([row, name]) => [name, row]));
  assert.deepEqual(Object.keys(rows), ['lacks-two', 'lacks-none']);
  assert.match(rows['lacks-two'] ?? '', /data-card-labels-missing="team area"/);
  assert.ok(textsOf(rows['lacks-two'] ?? '').some((text) => text.includes('team, area')));
  assert.doesNotMatch(rows['lacks-none'] ?? '', /data-card-labels-missing/);
});

test('an attached file opens by what it is: a picture previewed from the api, bytes read as text noted so, one too large offered as a download', async () => {
  const { CardFilesTab } = await import('../src/components/inbox/CardFilesTab.tsx');
  const { cardFileTextQuery } = await import('../src/lib/cardFileText.ts');
  const bytes = 'application/octet-stream';
  const files = [
    { name: 'shot.png', file: 'file_1', mediaType: 'image/png', size: 2048, inText: true, kept: true },
    { name: 'notes.md', file: 'file_2', mediaType: bytes, size: 64, inText: false, kept: true },
    { name: 'archive.zip', file: 'file_3', mediaType: bytes, size: 3_000_000, inText: false, kept: true },
  ];
  const card = inboxCard({ factory: 'mill', source: '', keys: [], files }) as import('../src/lib/api/inbox.ts').InboxCardPage;
  const opened = (open: string) =>
    routedWith(createElement(CardFilesTab, { card, open, onOpen: () => {} }), [[cardFileTextQuery(card, 'file_2').queryKey, '# Notes']]);
  assert.match(
    await opened('shot.png'),
    /<img [^>]*src="[^"]*\/files\/file_1\/content"[^>]*alt="shot\.png"|<img [^>]*alt="shot\.png"[^>]*src="[^"]*\/files\/file_1\/content"/,
  );
  const notes = await opened('notes.md');
  assert.ok(textsOf(notes).includes(`Stored as ${bytes}; shown as text.`));
  assert.match(notes, /data-markdown[^>]*><h\d[^>]*>Notes</);
  const archive = await opened('archive.zip');
  assert.match(archive, /<a [^>]*download="archive\.zip"/);
  assert.doesNotMatch(archive, /data-source|<img /);
});

test("a card's aside is drawn where it has a run, a send-back or a neighbour in a chain to say, and not for a card with none", async () => {
  const { asideShown } = await import('../src/components/inbox/CardAside.tsx');
  const shown = (over: Record<string, unknown>) => asideShown(inboxCard({ followedBy: [], ...over }));
  assert.equal(shown({}), false);
  for (const over of [
    { sentBackBy: ['route-it-s1s1'] },
    { startedAs: ['fix-it-r1'], state: 'running' },
    { after: ['a'] },
    { followedBy: ['b'] },
  ])
    assert.equal(shown(over), true, JSON.stringify(over));
});
