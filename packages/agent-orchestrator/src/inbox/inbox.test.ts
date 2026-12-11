/**
 * An inbox is cards before they are started: the card, and what `nemia get cards` makes of the folder and the run records — pure, as data.
 * What each refuses is a table at the end, one per function (`parseInboxCard`, `ideaCard`, `inboxNameRefusal`, `queueRefusal`,
 * `queueFactoryRefusal`), each row refused as `Invalid`, exit 2, or said, naming its facts. The inbox on disk is `inbox.store.test.ts`,
 * and the queue the tick drains `test/queue-store.test.ts`.
 */
import { afterAll, beforeAll, describe, test } from 'vitest';
import { queueFactoryRefusal } from './queue-factory.ts';
import assert from 'node:assert/strict';
import {
  cardLabels,
  fromText,
  ideaCard,
  ideaFactory,
  labelledText,
  INBOX_KEY_MEANINGS,
  INBOX_KEYS,
  inboxLines,
  inboxListing,
  inboxNameOf,
  inboxNameRefusal,
  nextQueued,
  noCardLine,
  noWorkflowRefusal,
  cardOrWhy,
  parseInboxCard,
  queuedText,
  queueLine,
  queueOrder,
  cardState,
  CARD_STATES,
  cardInPlay,
  type CardRun,
  type CardState,
  queueRefusal,
  queueRepo,
  startedRefusal,
  unfactoredCardRefusal,
  type InboxListing,
  type ListedWait,
  type Triggering,
  type Waiting,
} from './inbox.ts';
import { fromNote } from '../start/index.ts';
import { RUN_PHASES } from '../phase/phase.ts';
import { names } from '../../test/assessed.ts';

/**
 * A table of one line of meaning per key, as the board lays a card's keys out: why `meanings` is not one, or null (as
 * workflow.test.ts's).
 */
function meaningsRefusal(keys: readonly string[], meanings: Readonly<Record<string, string>>) {
  if (JSON.stringify(Object.keys(meanings)) !== JSON.stringify(keys))
    return `keys ${Object.keys(meanings).join(', ')} are not ${keys.join(', ')}, in that order` satisfies string | null;
  const bad = Object.entries(meanings).find(([, line]) => typeof line !== 'string' || !line.trim() || /[\r\n]/.test(line));
  return (bad ? `${bad[0]}'s meaning is not one line: ${JSON.stringify(bad[1])}` : null) satisfies string | null;
}

/**
 * Refused by name: exit 2, and every one of `patterns` in the message — never `String(err)`, which starts with `Error: ` — each a fact
 * the refusal carries (the file, the key at fault, the fix it names), never its sentence.
 */
const refusedWith =
  (...patterns: RegExp[]) =>
  (err: Error & { exitCode?: number }) =>
    err.exitCode === 2 && patterns.every((pattern) => pattern.test(err.message));

const read = (text: string, file = 'cache-the-views-k2q9.md') => parseInboxCard(file, text);

test("each of an inbox card's keys has one line of meaning, in the keys' order", () => {
  assert.equal(meaningsRefusal(INBOX_KEYS, INBOX_KEY_MEANINGS), null);
  const { workflow } = INBOX_KEY_MEANINGS;
  assert.match(String(meaningsRefusal(INBOX_KEYS, { workflow })), /are not workflow, repo/, 'refused: repo without a line');
  assert.match(
    String(meaningsRefusal(INBOX_KEYS, { ...INBOX_KEY_MEANINGS, repo: '' })),
    /^repo's meaning is not one line/,
    'refused: an empty line',
  );
});

test('a card is written with its keys in one order, whatever order its file had them in', () => {
  const backwards =
    '---\nkind: workflow\nlabels: { team: core }\nfrom: a-1x2y\nfactory: acme\ngate: plan\nqueued: 2026-09-16T10:00:00.000Z\nrepo: /home/me/code/app\nworkflow: dev\n---\nCache the views.\n';
  const written = labelledText(read(backwards), { team: 'core' });
  const keys = [...written.matchAll(/^(\w+):/gm)].map(([, key]) => key);
  assert.deepEqual(keys, ['workflow', 'repo', 'queued', 'gate', 'factory', 'from', 'labels'], written);
});

test('an inbox card is its file: the name without .md, `workflow:` and `repo:` from its frontmatter when set — each optional — and the body', () => {
  assert.deepEqual(read('---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/app\n---\nCache the views.\n\nBetween passes.\n'), {
    name: 'cache-the-views-k2q9',
    file: 'cache-the-views-k2q9.md',
    workflow: 'dev',
    repo: '/home/me/code/app',
    body: 'Cache the views.\n\nBetween passes.',
  });
  assert.deepEqual(
    read('Cache the views.\n'),
    { name: 'cache-the-views-k2q9', file: 'cache-the-views-k2q9.md', body: 'Cache the views.' },
    'no frontmatter: an idea, and nothing else',
  );
  assert.deepEqual(read('---\nkind: step\nrepo: /home/me/code/other\n---\nCache the views.\n'), {
    name: 'cache-the-views-k2q9',
    file: 'cache-the-views-k2q9.md',
    repo: '/home/me/code/other',
    body: 'Cache the views.',
  });
  assert.deepEqual(read('---\nkind: workflow\nworkflow: ../workflows/mine\n---\nx\n'), {
    name: 'cache-the-views-k2q9',
    file: 'cache-the-views-k2q9.md',
    workflow: '../workflows/mine',
    body: 'x',
  });
  assert.deepEqual(
    read('﻿---\r\n# what runs it\r\nworkflow: dev\r\n\r\n---\r\nCache the views.\r\n'),
    {
      name: 'cache-the-views-k2q9',
      file: 'cache-the-views-k2q9.md',
      workflow: 'dev',
      body: 'Cache the views.',
    },
    'saved on Windows, with a comment and a blank line in the frontmatter',
  );
  assert.deepEqual(
    read('---\nkind: step\n# no keys\n---\n---\ntitle: a brief that opens with a rule\n---\nx\n'),
    {
      name: 'cache-the-views-k2q9',
      file: 'cache-the-views-k2q9.md',
      body: '---\nkind: step\ntitle: a brief that opens with a rule\n---\nx',
    },
    'a frontmatter of only a comment, over a body that opens with a rule',
  );
});

test("`model:` names a step's model in the card's run alone, carried by the card, its listing, its line, a queue and a filing", () => {
  const text = '---\nkind: workflow\nworkflow: dev\nmodel: implement=fable, review=opus\n---\nCache the views.\n';
  const card = read(text);
  assert.deepEqual(card.model, { implement: 'fable', review: 'opus' });
  assert.equal(read('---\nkind: workflow\nworkflow: dev\n---\nx\n').model, undefined, 'no model unless it says so');

  const [listed] = inboxListing([{ file: 'cache-the-views-k2q9.md', text }], [], undefined, undefined, undefined, undefined, new Map());
  assert.deepEqual(listed.model, { implement: 'fable', review: 'opus' });
  assert.deepEqual(inboxLines([listed]), ['cache-the-views-k2q9  Cache the views.  workflow: dev  model: implement=fable, review=opus']);
  assert.equal(
    queuedText(card, '2026-09-16T10:00:00.000Z'),
    '---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T10:00:00.000Z\nmodel: implement=fable, review=opus\n---\nCache the views.\n',
    'queued: the models stay, in their order',
  );
  assert.equal(ideaCard('./idea.md', text, {}).text, text, "filed from a file whose frontmatter is a card's: kept");
});

test("ideaFactory: the factory an idea's own frontmatter names, never thrown for one that does not read", () => {
  const rows: [string, string | undefined, string][] = [
    ['---\nkind: workflow\nfactory: acme\nworkflow: dev\n---\nFix it\n', 'acme', "a card's frontmatter naming one"],
    ['---\nkind: workflow\nworkflow: dev\n---\nFix it\n', undefined, 'a frontmatter naming none'],
    ['Fix it\n', undefined, 'no frontmatter'],
    ['---\nkind: step\nfactory: acme\ntitle: x\n---\nFix it\n', undefined, 'a block of keys no card has: the body whole, as ideaCard reads it'],
    ['---\nkind: step\nfactory: acme\nqueued: 2026-01-01T00:00:00.000Z\n---\nFix it\n', undefined, 'a text ideaCard refuses'],
    ['', undefined, 'nothing in it'],
  ];
  for (const [text, factory, why] of rows) assert.equal(ideaFactory(text), factory, why);
});

test("`gate:` names the step a card's run waits at for a person, carried by the card, its listing, its line, a queue and a filing", () => {
  const card = read('---\nkind: workflow\nworkflow: dev-planned\ngate: plan\n---\nCache the views.\n');
  assert.deepEqual(card, {
    name: 'cache-the-views-k2q9',
    file: 'cache-the-views-k2q9.md',
    workflow: 'dev-planned',
    gate: 'plan',
    body: 'Cache the views.',
  });
  assert.equal(read('---\nkind: workflow\nworkflow: dev\n---\nx\n').gate, undefined, 'no gate unless it says so');

  const [listed] = inboxListing(
    [{ file: 'cache-the-views-k2q9.md', text: '---\nkind: workflow\nworkflow: dev-planned\ngate: plan\n---\nCache the views.\n' }],
    [],
    undefined,
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.equal(listed.gate, 'plan');
  assert.equal(
    Object.hasOwn(
      inboxListing([{ file: 'bare-a1b2.md', text: 'A bare idea.\n' }], [], undefined, undefined, undefined, undefined, new Map())[0],
      'gate',
    ),
    false,
    'a card with no gate lists none — the listing is what it was',
  );
  assert.deepEqual(inboxLines([listed]), ['cache-the-views-k2q9  Cache the views.  workflow: dev-planned  gate: plan']);

  assert.equal(
    queuedText(card, '2026-09-16T10:00:00.000Z'),
    '---\nkind: workflow\nworkflow: dev-planned\nqueued: 2026-09-16T10:00:00.000Z\ngate: plan\n---\nCache the views.\n',
    'queued, and taken back: the gate stays',
  );
  assert.equal(
    ideaCard('./idea.md', '---\nkind: workflow\nworkflow: dev-planned\ngate: plan\n---\nCache the views.\n', {}).text,
    '---\nkind: workflow\nworkflow: dev-planned\ngate: plan\n---\nCache the views.\n',
    "filed from a file whose frontmatter is a card's: the gate is kept",
  );
});

test('`factory:` names the factory that processes a card, carried by the card, its listing, its line, a queue and a filing, written last', () => {
  const text = '---\nkind: workflow\nworkflow: build\nfactory: shop\n---\nCache the views.\n';
  const card = read(text);
  assert.deepEqual(card, {
    name: 'cache-the-views-k2q9',
    file: 'cache-the-views-k2q9.md',
    workflow: 'build',
    factory: 'shop',
    body: 'Cache the views.',
  });
  assert.equal(
    Object.hasOwn(read('---\nkind: workflow\nworkflow: dev\n---\nx\n'), 'factory'),
    false,
    "no factory unless it says so: the default factory's",
  );
  assert.equal(read('---\nkind: step\nfactory: default\n---\nx\n').factory, 'default', 'the default factory by name, read as written');

  const [listed] = inboxListing([{ file: 'cache-the-views-k2q9.md', text }], [], undefined, undefined, undefined, undefined, new Map());
  assert.equal(listed.factory, 'shop');
  assert.equal(
    inboxListing([{ file: 'bare-a1b2.md', text: 'A bare idea.\n' }], [], undefined, undefined, undefined, undefined, new Map())[0].factory,
    null,
  );
  assert.deepEqual(inboxLines([listed]), ['cache-the-views-k2q9  Cache the views.  workflow: build  factory: shop']);

  assert.equal(
    queuedText(card, '2026-09-16T10:00:00.000Z'),
    '---\nkind: workflow\nworkflow: build\nqueued: 2026-09-16T10:00:00.000Z\nfactory: shop\n---\nCache the views.\n',
    'queued: the factory stays, last',
  );
  assert.equal(read(queuedText(card, null, 'dev')).factory, 'shop', 'taken back, with another workflow: the factory stays');
  assert.equal(
    ideaCard('./idea.md', '---\nkind: workflow\nfactory: shop\ngate: plan\nworkflow: build\n---\nCache the views.\n', {}).text,
    '---\nkind: workflow\nworkflow: build\ngate: plan\nfactory: shop\n---\nCache the views.\n',
    "filed from a file whose frontmatter is a card's: the factory is kept, and the keys written in their order",
  );
  assert.equal(
    ideaCard('the idea', 'Cache the views.', { workflow: 'build', factory: 'shop' }).text,
    '---\nkind: workflow\nworkflow: build\nfactory: shop\n---\nCache the views.\n',
  );
  assert.equal(
    ideaCard('./idea.md', '---\nkind: step\nfactory: shop\n---\nx\n', { factory: 'nemia-2', workflow: undefined }).text,
    '---\nkind: step\nfactory: nemia-2\n---\nx\n',
    "the factory given over the text's own, and a key given as undefined leaves none",
  );
});

test("`inboxListing`: each card by file name, with the runs whose record's `from` names it — an entry that is not a card listed with why, never hidden — and neither a hidden file nor a README", () => {
  const files = [
    { file: 'parse-the-flag-1x2y.md', text: '---\nkind: workflow\nworkflow: dev\n---\nParse the flag.\n\nIn cli.ts.\n' },
    { file: 'README.md', text: '# ideas\n' },
    { file: '.cache-the-views-k2q9.md.swp', text: '' },
    { file: 'cache-the-views-k2q9.md', text: '---\nkind: step\nrepo: /home/me/code/app\n---\n# Cache the views between passes.\n' },
    { file: 'broken-a1b2.md', text: '---\nkind: step\nafter: broken-a1b2\n---\nx\n' },
    { file: 'notes.txt', text: '' },
    { file: 'drafts/', text: '' },
  ];
  const runs = [
    { id: 'parse-the-flag-ab12', from: { inbox: 'parse-the-flag-1x2y' }, phase: 'succeeded' },
    { id: 'add-a-flag-cd34', phase: 'running' },
    { id: 'parse-the-flag-ef56', from: { inbox: 'parse-the-flag-1x2y' }, phase: 'waiting' },
    { id: 'broken-gh78', from: { inbox: 'broken-a1b2' }, phase: 'failed' },
  ] satisfies CardRun[];
  const listing = inboxListing(files, runs, undefined, undefined, undefined, undefined, new Map());
  const said = new Map(listing.map((l) => [l.name, l.error]));
  assert.deepEqual(
    listing.map((l) => ({ ...l, error: l.error === null ? null : 'refused' })),
    [
      {
        name: 'broken-a1b2',
        file: 'broken-a1b2.md',
        title: null,
        workflow: null,
        repo: null,
        factory: null,
        startedAs: ['broken-gh78'],
        labels: {},
        state: 'failed',
        phase: 'failed',
        filedAt: '',
        followedBy: [],
        chained: false,
        from: [],
        after: [],
        factoryRepo: null,
        error: 'refused',
      },
      {
        name: 'cache-the-views-k2q9',
        file: 'cache-the-views-k2q9.md',
        title: 'Cache the views between passes.',
        workflow: null,
        repo: '/home/me/code/app',
        factory: null,
        startedAs: [],
        labels: {},
        state: 'filed',
        phase: 'notStarted',
        filedAt: '',
        followedBy: [],
        chained: false,
        from: [],
        after: [],
        factoryRepo: null,
        error: null,
      },
      {
        name: 'drafts/',
        file: 'drafts/',
        title: null,
        workflow: null,
        repo: null,
        factory: null,
        startedAs: [],
        labels: {},
        state: 'filed',
        phase: 'notStarted',
        filedAt: '',
        followedBy: [],
        chained: false,
        from: [],
        after: [],
        factoryRepo: null,
        error: 'refused',
      },
      {
        name: 'notes.txt',
        file: 'notes.txt',
        title: null,
        workflow: null,
        repo: null,
        factory: null,
        startedAs: [],
        labels: {},
        state: 'filed',
        phase: 'notStarted',
        filedAt: '',
        followedBy: [],
        chained: false,
        from: [],
        after: [],
        factoryRepo: null,
        error: 'refused',
      },
      {
        name: 'parse-the-flag-1x2y',
        file: 'parse-the-flag-1x2y.md',
        title: 'Parse the flag.',
        workflow: 'dev',
        repo: null,
        factory: null,
        startedAs: ['parse-the-flag-ab12', 'parse-the-flag-ef56'],
        labels: {},
        state: 'waiting',
        phase: 'waiting',
        filedAt: '',
        followedBy: [],
        chained: false,
        from: [],
        after: [],
        factoryRepo: null,
        error: null,
      },
    ] satisfies InboxListing[],
  );
  const broken = said.get('broken-a1b2')!;
  assert.match(broken, /^broken-a1b2\.md: `after: broken-a1b2` names the card itself/);
  assert.match(broken, /Take broken-a1b2 off the line\.$/);
  for (const name of ['drafts/', 'notes.txt']) {
    const error = said.get(name)!;
    assert.ok(error.startsWith(`${name}: not a card.`), error);
    assert.ok(error.includes('name it <name>.md'), error);
  }
  assert.deepEqual(inboxListing([], runs, undefined, undefined, undefined, undefined, new Map()), []);

  assert.deepEqual(
    inboxListing(
      [files[3]],
      [{ id: 'gone-1234', from: { inbox: 'parse-the-flag-1x2y' }, phase: 'running' }],
      undefined,
      undefined,
      undefined,
      undefined,
      new Map(),
    ).map((l) => l.startedAs),
    [[]],
    'a record naming a card no longer there lists nothing: that card was started, and removed',
  );
});

test('a card whose run started a child through a node lists both runs in the order they were made, and stands where the child does', () => {
  const card = [{ file: 'parse-the-flag-1x2y.md', text: '---\nkind: workflow\nworkflow: dev\n---\nParse the flag.\n' }];
  const runs = (parent: CardRun['phase'], child: CardRun['phase']) =>
    [
      { id: 'child-ef56', startedBy: { run: 'parent-ab12', node: 'handoff' }, createdAt: '2026-11-01T10:05:00.000Z', phase: child },
      { id: 'parent-ab12', from: { inbox: 'parse-the-flag-1x2y' }, createdAt: '2026-11-01T10:00:00.000Z', phase: parent },
    ] satisfies CardRun[];
  const [running] = inboxListing(card, runs('succeeded', 'running'), undefined, undefined, undefined, undefined, new Map());
  assert.deepEqual(running?.startedAs, ['parent-ab12', 'child-ef56'], 'both, the parent first whatever order the store lists them');
  assert.equal(running?.state, 'running', "the child's phase while it runs, though the parent ended");
  const [ended] = inboxListing(card, runs('succeeded', 'failed'), undefined, undefined, undefined, undefined, new Map());
  assert.equal(ended?.state, 'failed', "the child's end once it ends");
  const [unrelated] = inboxListing(
    card,
    [{ id: 'loose-9z9z', startedBy: { run: 'nobody', node: 'x' }, phase: 'running' }],
    undefined,
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.deepEqual(unrelated?.startedAs, [], 'a run started by a run that is no card work is no work of the card');
});

test("`nemia get cards` prints a line per entry: the name, the first line of the body, workflow and an old card's retired repo when set, and started as — or why it is not a card", () => {
  const listing = inboxListing(
    [
      {
        file: 'parse-the-flag-1x2y.md',
        text: '---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/app\n---\nParse the flag option in cli.ts, and every option after it on the same line.\n',
      },
      { file: 'cache-a1.md', text: 'Cache the views.\n' },
      { file: 'notes.txt', text: '' },
    ],
    [{ id: 'cache-the-views-ab12', from: { inbox: 'cache-a1' }, phase: 'succeeded' }],
    undefined,
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.deepEqual(inboxLines(listing), [
    'cache-a1             Cache the views.  started as cache-the-views-ab12, succeeded',
    'notes.txt            notes.txt: not a card. The inbox holds one markdown file per card, <name>.md — move it out, or, for a card, name it <name>.md.',
    'parse-the-flag-1x2y  Parse the flag option in cli.ts, and every option after  workflow: dev  repo: /home/me/code/app (retired)',
  ]);
  assert.deepEqual(inboxLines([]), []);
  assert.deepEqual(
    inboxLines(
      inboxListing(
        [{ file: 'cache-a1.md', text: 'Cache the views.\n' }],
        [{ id: 'r-1', from: { inbox: 'cache-a1' }, phase: 'waiting' }],
        undefined,
        undefined,
        undefined,
        undefined,
        new Map(),
      ),
    ),
    ['cache-a1  Cache the views.  started as r-1, waiting on you'],
    'a run that waits on a person says so',
  );
});

test('`noCardLine` says the inbox has no card of that name, and which it has — the name without its .md when that is one', () => {
  assert.equal(
    noCardLine('cache-the-views', ['parse-the-flag-1x2y', 'cache-the-views-k2q9']),
    'no card cache-the-views in the inbox. Its cards are: cache-the-views-k2q9, parse-the-flag-1x2y.',
  );
  assert.equal(
    noCardLine('cache-the-views-k2q9.md', ['cache-the-views-k2q9']),
    'no card cache-the-views-k2q9.md in the inbox. A card is named without its .md: `cache-the-views-k2q9`. Its cards are: cache-the-views-k2q9.',
  );
  assert.equal(noCardLine('anything', []), 'no card anything in the inbox. The inbox is empty.');
});

test("`ideaCard`: a note is the body; a file whose frontmatter is an inbox card's gives its keys; any other text is the body whole — and `--workflow` is written over the text's own", () => {
  assert.deepEqual(ideaCard('the idea', 'Cache the views.\n\nBetween passes.  \n', {}), {
    text: 'Cache the views.\n\nBetween passes.\n',
    body: 'Cache the views.\n\nBetween passes.',
  });
  assert.deepEqual(ideaCard('the idea', 'Cache the views.', { workflow: 'dev', factory: 'shop' }), {
    text: '---\nkind: workflow\nworkflow: dev\nfactory: shop\n---\nCache the views.\n',
    body: 'Cache the views.',
  });
  assert.deepEqual(ideaCard('./idea.md', '---\nkind: workflow\n# mine\nworkflow: ui\n---\nCache the views.\n', { workflow: 'dev' }), {
    text: '---\nkind: workflow\nworkflow: dev\n---\nCache the views.\n',
    body: 'Cache the views.',
  });
  assert.deepEqual(ideaCard('./idea.md', '﻿Cache the views.\r\nBetween passes.\r\n', {}), {
    text: 'Cache the views.\nBetween passes.\n',
    body: 'Cache the views.\nBetween passes.',
  });
  const brief = '---\nkind: workflow\ntitle: the flag\nworkflow: dev\n---\nParse it.';
  const kept = ideaCard('./brief.md', `${brief}\n`, {});
  assert.deepEqual(
    kept,
    { text: `---\nkind: step\n# the idea below opens with a rule of its own\n---\n${brief}\n`, body: brief },
    "not a card's frontmatter, so the text is the body whole, kept from being read as frontmatter by a comment before it",
  );
  assert.equal(parseInboxCard('brief-ab12.md', kept.text).body, brief, 'the card it writes reads back as the text it was given');
  assert.equal(ideaCard('./brief.md', brief, { workflow: 'dev' }).text, `---\nkind: workflow\nworkflow: dev\n---\n${brief}\n`);
  assert.equal(
    ideaCard('the idea', '---\nkind: step\nA note that opens with a rule.\n', {}).body,
    '---\nkind: step\nA note that opens with a rule.',
    'a rule that never closes is the body',
  );
});

test('`ideaCard` reads a YAML card — quoted values, `from:` as a list — and writes it back as YAML, quoting a value that needs it', () => {
  const yaml = '---\nkind: workflow\nworkflow: "dev"\nfactory: shop\nfrom:\n  - a-1x2y\n  - b-3z4w\n---\nCache the views.\n';
  const filed = ideaCard('./idea.md', yaml, {});
  assert.equal(
    filed.text,
    '---\nkind: workflow\nworkflow: dev\nfactory: shop\nfrom: a-1x2y, b-3z4w\n---\nCache the views.\n',
    'a card, its keys read as YAML and written in the line form wherever it reads back the same',
  );
  const odd = ideaCard('the idea', 'Cache the views.', { workflow: 'dev #2: the views' });
  assert.equal(read(odd.text).workflow, 'dev #2: the views', 'a value YAML would read otherwise is quoted, and reads back');
  assert.equal(read(fromText(read(odd.text), ['a-1x2y'])).workflow, 'dev #2: the views', 'and written again the same');
  assert.equal(
    ideaCard('./brief.md', '---\nkind: step\nIn short: cache the views\n---\nBetween passes.\n', {}).body,
    '---\nkind: step\nIn short: cache the views\n---\nBetween passes.',
    "a block whose key is no card's is the body whole",
  );
});

describe("`ideaCard` files a card's workflow by its name, and refuses a path, given or the file's own, and a `repo:` in the file, retired, each naming the fix", () => {
  beforeAll(() => {
    assert.equal(filed('dev'), 'dev', 'a name is the one its factory offers, found at start');
    assert.equal(filed('ui', { workflow: 'dev' }), 'dev', 'the flag over it');
  });
  const filed = (workflow: string, given: { workflow?: string } = {}) =>
    parseInboxCard('x-ab12.md', ideaCard('./plans/idea.md', `---\nkind: workflow\nworkflow: ${workflow}\n---\nCache the views.\n`, given).text).workflow;
  const rows: [string, () => unknown, RegExp][] = [
    ["the file's own path", () => filed('../workflows/dev'), /\.\.\/workflows\/dev/],
    ['a path given', () => filed('dev', { workflow: '/home/me/mine' }), /\/home\/me\/mine/],
    ['`.` given', () => filed('dev', { workflow: '.' }), /workflow/],
    [
      "a repo: in the file's frontmatter",
      () => ideaCard('./idea.md', '---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/app\n---\nx\n', {}),
      /\/home\/me\/code\/app[\s\S]*nemia edit factories\/<factory>/,
    ],
  ];
  for (const [name, act, fact] of rows) test(name, () => assert.throws(act, refusedWith(fact, /Nothing was filed/)));
});

test('`inboxNameOf`: every path under the inbox names a card — `<inbox>/<name>.md`, and `<inbox>/<name>` as `nemia get cards` lists it — for the start to refuse by name when it is not one; a path outside the inbox, and the inbox itself, names none', () => {
  const inbox = '/home/me/.agent-workflows/inbox';
  assert.equal(inboxNameOf(`${inbox}/cache-the-views-k2q9.md`, inbox), 'cache-the-views-k2q9');
  assert.equal(
    inboxNameOf(`${inbox}/cache-the-views-k2q9`, inbox),
    'cache-the-views-k2q9',
    'the name nemia get cards lists, typed after the folder',
  );
  assert.equal(inboxNameOf(`${inbox}/gone-a1b2.md`, inbox), 'gone-a1b2', "whether it is there is the start's to say");
  assert.equal(inboxNameOf(`${inbox}/notes.txt`, inbox), 'notes.txt', 'and whether it is a card');
  assert.equal(inboxNameOf(`${inbox}/drafts/idea.md`, inbox), 'drafts/idea', 'and whether it is a name');
  assert.equal(inboxNameOf(`${inbox}/.md`, inbox), '');
  assert.equal(inboxNameOf(`${inbox}/..hidden.md`, inbox), '..hidden');
  for (const at of [
    inbox,
    `${inbox}/`,
    '/home/me/plans/q3/a.md',
    '/home/me/.agent-workflows/inbox-old/idea.md',
    '/home/me/.agent-workflows/idea.md',
    `${inbox}/../runs/r-1.json`,
    '/',
  ]) {
    assert.equal(inboxNameOf(at, inbox), null, at);
  }
});

test('a card with no workflow is refused naming the workflows the repository has, and how to name one — or that it has none; a card a record names as started, naming the run and how to file the idea again; `nemia decide` names the card a run came from', () => {
  const card = { name: 'cache-the-views-k2q9', file: 'cache-the-views-k2q9.md' };
  const where = '/home/me/.agent-workflows/inbox/cache-the-views-k2q9.md';
  names(
    noWorkflowRefusal(card, where, { by: 'the factory shop', workflows: ['dev', 'ui'] }),
    'cache-the-views-k2q9.md',
    'the factory shop',
    'dev, ui',
    `nemia start ${where} --workflows dev`,
    '`workflow: dev`',
  );
  names(
    noWorkflowRefusal(card, where, { by: '/home/me/code/app/workflows', workflows: [] }, '../workflows/dev'),
    '`workflow: ../workflows/dev`',
    '/home/me/code/app/workflows',
    `nemia start ${where} --workflows <name>`,
  );
  const once = startedRefusal(card, where, ['cache-the-views-ab12']);
  assert.ok(once.includes('cache-the-views-ab12'), once);
  assert.ok(once.includes(`nemia inbox add ${where}`), once);
  assert.match(
    startedRefusal(card, where, ['a-1', 'b-2']),
    /^cache-the-views-k2q9\.md: this card was started as a-1, b-2 — their records say so — /,
  );
  assert.equal(fromNote({ from: { inbox: 'cache-the-views-k2q9' } }), 'from inbox card cache-the-views-k2q9');
  assert.equal(fromNote({}), undefined);
});

test('a queued card is a card with `queued:`, the ISO time it was queued, to the millisecond or the second', () => {
  assert.deepEqual(read('---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T10:00:00.000Z\n---\nCache the views.\n'), {
    name: 'cache-the-views-k2q9',
    file: 'cache-the-views-k2q9.md',
    workflow: 'dev',
    queued: '2026-09-16T10:00:00.000Z',
    body: 'Cache the views.',
  });
  assert.equal(read('---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T10:00:00Z\n---\nx\n').queued, '2026-09-16T10:00:00Z', 'to the second');
});

test('`queuedText` writes `queued:` on a card, or takes it off, with `--workflow` over its own and its repo kept, and reads back as a card or is refused as one', () => {
  const card = read('---\nkind: step\nrepo: /home/me/code/app\n---\nCache the views.\n');
  assert.equal(
    queuedText(card, '2026-09-16T10:00:00.000Z', 'dev'),
    '---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/app\nqueued: 2026-09-16T10:00:00.000Z\n---\nCache the views.\n',
  );
  const queued = read('---\nkind: workflow\n# mine\nworkflow: dev\nqueued: 2026-09-16T10:00:00.000Z\n---\nCache the views.\n');
  assert.equal(queuedText(queued, null), '---\nkind: workflow\nworkflow: dev\n---\nCache the views.\n', 'taken off, its comment with it');
  const ruled = read('---\nkind: step\n# no keys\n---\n---\ntitle: a rule of its own\n---\nx\n');
  assert.equal(
    parseInboxCard('x-ab12.md', queuedText({ ...ruled, workflow: 'dev', queued: '2026-09-16T10:00:00.000Z' }, null, undefined)).body,
    ruled.body,
    'a body that opens with a rule still reads as the body',
  );
  assert.throws(
    () => queuedText(card, '2026-09-16T10:00:00.000Z'),
    refusedWith(/`queued:` with no `workflow:`/),
    'the text it gives reads back as a card, or is refused as one',
  );
});

test("`inboxListing` gives each queued card its place in the order — by when it was queued, then by name, a card a run was started from out of it — and the tick's last try only while the card reads as it did; `nextQueued` passes over a card refused on the repository it would be tried on, never one that failed otherwise; `nemia get cards` says it all", () => {
  const card = (workflow: string, queued?: string, title = 'x') =>
    `---\nkind: workflow\nworkflow: ${workflow}\n${queued ? `queued: ${queued}\n` : ''}---\n${title}\n`;
  const files = [
    { file: 'b-late.md', text: card('dev', '2026-09-16T10:05:00.000Z', 'Late') },
    { file: 'a-tied.md', text: card('dev', '2026-09-16T10:01:00.000Z', 'Tied, and first by name') },
    { file: 'c-tied.md', text: card('dev', '2026-09-16T10:01:00.000Z', 'Tied') },
    { file: 'd-first.md', text: card('nope', '2026-09-16T09:00:00.000Z', 'First, and refused') },
    { file: 'e-started.md', text: card('dev', '2026-09-16T08:00:00.000Z', 'Started by hand') },
    { file: 'f-parked.md', text: card('dev', undefined, 'Parked') },
  ];
  const app = '/home/me/code/app';
  const noGit = 'Command failed: git rev-parse HEAD / fatal: not a git repository (or any of the parent directories): .git';
  const dFirstWhy = 'd-first.md: `workflow: nope` — no workflow folder.';
  const tries = new Map([
    [
      'd-first',
      {
        at: '2026-09-16T10:06:00.000Z',
        text: files[3].text,
        repo: app,
        why: dFirstWhy,
        refused: true,
      },
    ],
    [
      'b-late',
      { at: '2026-09-16T10:06:00.000Z', text: 'the card as it was before an edit', repo: app, why: 'refused once', refused: true },
    ],
    ['a-tied', { at: '2026-09-16T10:07:00.000Z', text: files[1].text, repo: app, why: noGit, refused: false }],
  ]);
  const listing = inboxListing(
    files,
    [{ id: 'started-by-hand-ab12', from: { inbox: 'e-started' }, phase: 'succeeded' }],
    tries,
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.deepEqual(
    listing.map((l) => [l.name, l.state, l.queued, l.tried]),
    [
      [
        'a-tied',
        'queued',
        { at: '2026-09-16T10:01:00.000Z', place: 2 },
        { at: '2026-09-16T10:07:00.000Z', repo: app, why: noGit, refused: false },
      ],
      ['b-late', 'queued', { at: '2026-09-16T10:05:00.000Z', place: 4 }, undefined],
      ['c-tied', 'queued', { at: '2026-09-16T10:01:00.000Z', place: 3 }, undefined],
      [
        'd-first',
        'refused',
        { at: '2026-09-16T09:00:00.000Z', place: 1 },
        { at: '2026-09-16T10:06:00.000Z', repo: app, why: 'd-first.md: `workflow: nope` — no workflow folder.', refused: true },
      ],
      ['e-started', 'succeeded', { at: '2026-09-16T08:00:00.000Z', place: null }, undefined],
      ['f-parked', 'filed', undefined, undefined],
    ],
  );
  assert.equal(
    Object.hasOwn(
      listing.find((l) => l.name === 'f-parked')!,
      'queued',
    ),
    false,
    'a card not queued has no key of it',
  );
  assert.deepEqual(
    queueOrder(listing).map((l) => l.name),
    ['d-first', 'a-tied', 'c-tied', 'b-late'],
  );
  assert.equal(
    nextQueued(listing, app)?.name,
    'a-tied',
    'the refused card passed over, and the one after it next — which failed, and is tried again',
  );
  assert.equal(
    nextQueued(listing, '/home/me/code/other')?.name,
    'd-first',
    'a card that names no repository, refused on another, is tried on this one',
  );
  assert.equal(
    nextQueued(inboxListing(files.slice(5), [], undefined, undefined, undefined, undefined, new Map()), app),
    undefined,
    'nothing queued',
  );

  const lines = inboxLines(listing, true);
  assert.deepEqual(
    lines.map((line) => line.split(' — ')[0]),
    [
      'a-tied     Tied, and first by name  workflow: dev  queued 2 of 4',
      'b-late     Late  workflow: dev  queued 4 of 4',
      'c-tied     Tied  workflow: dev  queued 3 of 4',
      'd-first    First, and refused  workflow: nope  queued 1 of 4',
      'e-started  Started by hand  workflow: dev  started as started-by-hand-ab12, succeeded',
      'f-parked   Parked  workflow: dev',
    ],
    'each card on one line, its try said after it only where there is one',
  );
  assert.equal(lines.filter((line) => line.includes(' — ')).length, 2);
  const [failed, , , notStarted] = lines;
  assert.ok(failed.includes(` — failed at 2026-09-16T10:07:00.000Z on ${app}: ${noGit} — `), failed);
  assert.match(failed, /not a refusal: the tick tries it again/);
  assert.ok(notStarted.includes(` — not started at 2026-09-16T10:06:00.000Z on ${app}: ${dFirstWhy} `), notStarted);
  assert.match(notStarted, /Edit the card/);
  assert.match(notStarted, /run nemia up in the repository it is about/);

  assert.equal(
    inboxLines(listing).find((line) => line.startsWith('d-first')),
    `d-first    First, and refused  workflow: nope  queued 1 of 4 — not started at 2026-09-16T10:06:00.000Z: d-first.md: \`workflow: nope\` — no workflow folder. Edit the card, or take it back and queue it again, and the tick tries it again`,
    'as shipped, a card that names no factory is told of no repository to run a daemon in',
  );
  const named = inboxListing(
    [{ file: 'g-named.md', text: `---\nkind: workflow\nworkflow: nope\nrepo: ${app}\nqueued: 2026-09-16T09:00:00.000Z\n---\nNamed\n` }],
    [],
    new Map([
      [
        'g-named',
        {
          at: '2026-09-16T10:06:00.000Z',
          text: `---\nkind: workflow\nworkflow: nope\nrepo: ${app}\nqueued: 2026-09-16T09:00:00.000Z\n---\nNamed\n`,
          repo: app,
          why: 'g-named.md: no workflow folder.',
          refused: true,
        },
      ],
    ]),
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.equal(nextQueued(named, app), undefined, "refused on the daemon's repository, passed over there");
  assert.equal(
    nextQueued(named, '/home/me/code/other')?.name,
    'g-named',
    "its retired repo: is not read: from a daemon elsewhere, it is a new try on the daemon's",
  );
  assert.equal(
    inboxLines(named)[0],
    `g-named  Named  workflow: nope  repo: ${app} (retired)  queued 1 of 1 — not started at 2026-09-16T10:06:00.000Z: g-named.md: no workflow folder. Edit the card, or take it back and queue it again, and the tick tries it again`,
    'as shipped, a card that names no factory is told of no repository to run a daemon in',
  );
});

describe("`cardState`: one closed word per entry — its run's phase whatever the card carries, the first still in play, else the first that ended without succeeding; then refused, queued, filed", () => {
  const rows: [string, Parameters<typeof cardState>[0], CardState][] = [
    ...RUN_PHASES.map(
      (phase) =>
        [`its run is ${phase}`, { queued: false, refused: false, phases: [phase] }, phase] satisfies [
          string,
          Parameters<typeof cardState>[0],
          CardState,
        ],
    ),
    ['its run is running, though it is queued and was refused', { phases: ['running'], queued: true, refused: true }, 'running'],
    [
      'two runs, one ended and one still in play: the one in play',
      { phases: ['succeeded', 'running'], queued: false, refused: false },
      'running',
    ],
    [
      'two runs, one failed and one succeeded: the failed one, whichever came first',
      { phases: ['succeeded', 'failed'], queued: false, refused: false },
      'failed',
    ],
    ['two runs, both succeeded', { phases: ['succeeded', 'succeeded'], queued: false, refused: false }, 'succeeded'],
    ['queued, its try as it stands refused', { phases: [], queued: true, refused: true }, 'refused'],
    ['queued, its try failed otherwise', { phases: [], queued: true, refused: false }, 'queued'],
    ['neither queued nor started, or its run removed', { phases: [], queued: false, refused: false }, 'filed'],
  ];
  for (const [name, entry, state] of rows) test(name, () => assert.equal(cardState(entry), state));
  afterAll(() => {
    assert.deepEqual([...new Set(rows.map(([, , state]) => state))].sort(), [...CARD_STATES].sort(), 'every state has its row');
  });
});

describe('`CARD_IN_PLAY`: a card not started and one whose run has not ended are in play; one whose run ended is not', () => {
  const rows: [CardState, boolean][] = [
    ['filed', true],
    ['queued', true],
    ['refused', true],
    ['pending', true],
    ['running', true],
    ['waiting', true],
    ['succeeded', false],
    ['failed', false],
    ['stopped', false],
    ['cancelled', false],
  ];
  for (const [state, inPlay] of rows) test(state, () => assert.equal(cardInPlay({ state }), inPlay));
  afterAll(() => {
    assert.deepEqual(rows.map(([state]) => state).sort(), [...CARD_STATES].sort(), 'every state has its row');
  });
});

test("a queued card of a factory is tried on the repository its wiring names for the workflow, else its only one, never the card's repo:, and its refusal there is remembered: `nextQueued` passes over it from a daemon anywhere — `queueRepo` says the daemon's repository only for a card of the default factory", () => {
  const text = '---\nkind: workflow\nworkflow: build\nqueued: 2026-09-16T09:00:00.000Z\nfactory: solo\n---\nSolo\n';
  const refused = { at: '2026-09-16T10:06:00.000Z', text, repo: '/repos/solo', why: 'build: not offered.', refused: true };
  const listing = inboxListing(
    [{ file: 'solo-a1b2.md', text }],
    [],
    new Map([['solo-a1b2', refused]]),
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  const factories = new Map([
    ['solo', { volumes: [{ path: '/repos/solo', readOnly: false }] }],
    [
      'duo',
      {
        volumes: [
          { path: '/repos/a', readOnly: false },
          { path: '/repos/b', readOnly: false },
        ],
      },
    ],
    [
      'wired',
      {
        volumes: [
          { path: '/repos/a', readOnly: false },
          { path: '/repos/b', readOnly: false },
        ],
        workflowRepos: { build: 'b' },
      },
    ],
  ]);
  assert.equal(nextQueued(listing, '/elsewhere', factories), undefined, "refused on its factory's repository: passed over");
  assert.equal(
    nextQueued(listing, '/elsewhere')?.name,
    'solo-a1b2',
    'with no factory read, it would be tried on none, where it was not refused',
  );

  const card = (workflow: string | null, factory: string | null) => ({ workflow, factory });
  assert.deepEqual(queueRepo(card('build', 'solo'), '/daemon', factories), { repo: '/repos/solo', fromDaemon: false });
  assert.deepEqual(queueRepo(card('build', 'wired'), '/daemon', factories), { repo: '/repos/b', fromDaemon: false });
  assert.deepEqual(queueRepo(card('build', 'duo'), '/daemon', factories), { repo: '', fromDaemon: false }, 'unwired: none');
  assert.deepEqual(queueRepo(card('build', 'gone'), '/daemon', factories), { repo: '', fromDaemon: false }, 'a factory that does not read');
  assert.deepEqual(queueRepo(card('../flows/build', 'solo'), '/daemon', factories), { repo: '', fromDaemon: false }, 'an old path');
  assert.deepEqual(queueRepo(card('build', null), '/daemon', factories), { repo: '/daemon', fromDaemon: true });

  const listed = (factory: string, repo: string, own = '', wiring = factories) =>
    inboxListing(
      [{ file: `${factory}-a1b2.md`, text: text.replace('factory: solo', `factory: ${factory}${own}`) }],
      [],
      new Map([[`${factory}-a1b2`, { ...refused, text: text.replace('factory: solo', `factory: ${factory}${own}`), repo }]]),
      wiring,
      undefined,
      undefined,
      new Map(),
    );
  const solo = listed('solo', '/repos/solo');
  assert.equal(solo[0].factoryRepo, '/repos/solo');
  assert.equal(listed('duo', '')[0].factoryRepo, null, 'a factory of several repositories that names none picks none');
  assert.equal(listed('wired', '')[0].factoryRepo, '/repos/b', 'one that names one picks it');
  assert.equal(listed('gone', '')[0].factoryRepo, null, 'a factory that does not read picks none');
  assert.equal(listed('solo', '/repos/solo', '\nrepo: /home/me/code/app')[0].factoryRepo, '/repos/solo', "an old card's repo: is not read");
  assert.equal(listing[0].factoryRepo, null, 'no factories handed');
  assert.deepEqual(inboxLines(solo), [
    "solo-a1b2  Solo  workflow: build  factory: solo  queued 1 of 1 — not started at 2026-09-16T10:06:00.000Z on /repos/solo, its factory's repository for its workflow: build: not offered. Edit the card, or take it back and queue it again, and the tick tries it again",
  ]);
  const unwired = listed('duo', '');
  assert.equal(nextQueued(unwired, '/daemon', factories), undefined, 'refused on none, and none is what it would be tried on now');
  const rewired = new Map([
    ...factories,
    [
      'duo',
      {
        volumes: [
          { path: '/repos/a', readOnly: false },
          { path: '/repos/b', readOnly: false },
        ],
        workflowRepos: { build: 'a' },
      },
    ],
  ]);
  assert.equal(nextQueued(unwired, '/daemon', rewired)?.name, 'duo-a1b2', 'wired since: a new try');
  assert.doesNotMatch(inboxLines(unwired)[0], / on |nemia up/, 'tried on none: no repository said, and no daemon to run elsewhere');
});

test('a card whose factory requires label keys it carries no value for lists them with the values the factory takes; none otherwise', () => {
  const text = (labels: string) => `---\nkind: workflow\nworkflow: build\nfactory: f\n${labels}---\nSolo.\n`;
  const factories = new Map([
    ['f', { volumes: [], requiredLabels: ['team', 'stage'], labelValues: { team: ['core', 'web'] } }],
    ['none', { volumes: [] }],
  ]);
  const listed = (body: string, wiring = factories) =>
    inboxListing([{ file: 'solo-a1b2.md', text: body }], [], new Map(), wiring, undefined, undefined, new Map())[0];
  const keys = (body: string) => (listed(body).labelsMissing ?? []).map((m) => m.key).sort();
  assert.deepEqual(listed(text('')).labelsMissing?.find((m) => m.key === 'team')?.takes, ['core', 'web']);
  assert.deepEqual(listed(text('')).labelsMissing?.find((m) => m.key === 'stage')?.takes, []);
  assert.deepEqual(keys(text('')), ['stage', 'team']);
  assert.deepEqual(keys(text('labels:\n  team: core\n')), ['stage']);
  assert.deepEqual(keys(text('labels:\n  team: ""\n')), ['stage', 'team']);
  assert.equal(listed(text('labels:\n  team: core\n  stage: a\n')).labelsMissing, undefined);
  assert.equal(listed(text('').replace('factory: f', 'factory: none')).labelsMissing, undefined, 'a factory requiring none');
  assert.equal(listed(text('').replace('factory: f\n', '')).labelsMissing, undefined, 'the default factory');
});

test('`queueLine`: what `nemia up` logs of the queue — `started <card> as <runId>`, a `queued:` line its start could not take off with what then, a start refused with how to have it tried again, and one that failed otherwise, tried again', () => {
  assert.equal(
    queueLine({ card: 'cache-the-views-k2q9', run: 'cache-the-views-between-pass-ab12' }),
    'started cache-the-views-k2q9 as cache-the-views-between-pass-ab12',
  );
  const left = '/inbox/cache-the-views-k2q9.md keeps its queued: line — EACCES';
  const stillQueued = queueLine({ card: 'cache-the-views-k2q9', run: 'cache-ab12', queueLeft: left });
  assert.ok(stillQueued.startsWith('started cache-the-views-k2q9 as cache-ab12 — '), stillQueued);
  assert.ok(stillQueued.includes(left), stillQueued);
  assert.ok(stillQueued.includes('nemia inbox queue cache-the-views-k2q9 --off'), stillQueued);

  const noFolder = 'cache-the-views-k2q9.md: `workflow: nope` — no workflow folder.';
  const notStarted = queueLine({ card: 'cache-the-views-k2q9', refused: noFolder });
  assert.ok(notStarted.startsWith(`cache-the-views-k2q9 not started: ${noFolder} — `), notStarted);
  assert.match(notStarted, /left queued as it is/);
  assert.match(notStarted, /nemia inbox queue cache-the-views-k2q9 --off/);
  assert.match(notStarted, /then nemia inbox queue cache-the-views-k2q9\)$/);

  const elsewhere = queueLine({ card: 'cache-the-views-k2q9', refused: noFolder, on: '/home/me/code/app' });
  assert.ok(elsewhere.startsWith(`cache-the-views-k2q9 not started on /home/me/code/app: ${noFolder} — `), elsewhere);
  assert.match(elsewhere, /nemia inbox queue cache-the-views-k2q9 --off/);
  assert.match(elsewhere, /, or run nemia up in the repository it is about$/);
  assert.equal(
    queueLine({ card: 'cache-the-views-k2q9', failed: 'Command failed: git rev-parse HEAD / fatal: not a git repository', again: false }),
    'cache-the-views-k2q9 not started: Command failed: git rev-parse HEAD / fatal: not a git repository — not a refusal: tried again on the next pass, where it keeps its place, and said again only if it fails otherwise',
  );
});

test('a queued card whose old `repo:` names no directory any more still reads and keeps its place — its repo: is retired and never read — while a card that does not read is in no queue', () => {
  const gone = '---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/gone\nqueued: 2026-09-16T09:00:00.000Z\n---\nIts repository is gone\n';
  const files = [
    { file: 'gone-a1b2.md', text: gone },
    { file: 'behind-c3d4.md', text: '---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T09:05:00.000Z\n---\nBehind it\n' },
    { file: 'broken-e5f6.md', text: '---\nkind: workflow\nworkflow: dev\nharness: codex\nqueued: 2026-09-16T08:00:00.000Z\n---\nA key it does not have\n' },
  ];
  const listing = inboxListing(files, [], undefined, undefined, undefined, undefined, new Map());
  assert.deepEqual(
    listing.map((l) => [l.name, l.error?.slice(0, 40) ?? null, l.repo, l.queued]),
    [
      ['behind-c3d4', null, null, { at: '2026-09-16T09:05:00.000Z', place: 2 }],
      ['broken-e5f6', 'broken-e5f6.md: `harness` is not a key a', null, undefined],
      ['gone-a1b2', null, '/home/me/code/gone', { at: '2026-09-16T09:00:00.000Z', place: 1 }],
    ],
  );
  assert.equal(nextQueued(listing, '/home/me/code/app')?.name, 'gone-a1b2', 'the tick tries it first, in its order');
  const refused = inboxListing(
    files,
    [],
    new Map([['gone-a1b2', { at: '2026-09-16T10:00:00.000Z', text: gone, repo: '/home/me/code/app', why: 'x', refused: true }]]),
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.equal(nextQueued(refused, '/home/me/code/app')?.name, 'behind-c3d4', 'once refused as it stands, passed over');
});

test("REFUSED: a card that names no factory, naming its file, the line to write with the factories, the start's fix only when it has one, and how a new card names one", () => {
  assert.equal(
    unfactoredCardRefusal('/s/inbox/a.md', ['shop', 'abc'], '--factory <name>'),
    '/s/inbox/a.md: this card names no factory, and a card is started only in the factory named for it, never one taken from its folder, which can be two factories\'. Write `factory: <name>` in its frontmatter — one of abc, shop, or name it at start: --factory <name>; a new card names it as it is filed: nemia inbox add "<idea>" --factory <name>. Nothing was started.',
  );
  const queued = unfactoredCardRefusal('/s/inbox/a.md', []);
  assert.match(queued, /— once one is filed: nemia factory add <name> --volume <root>:rw; a new card/);
  assert.equal(queued.includes('at start'), false, 'the queue has no start words of its own');
});

test("`from:` names the runs a card's run is handed as context, in the order written, listed and written back", () => {
  const card = read('---\nkind: workflow\nworkflow: build\nfrom: a-1x2y,  b-3z4w\n---\nCache the views.\n');
  assert.deepEqual(card.from, ['a-1x2y', 'b-3z4w']);
  assert.equal(Object.hasOwn(read('---\nkind: workflow\nworkflow: dev\n---\nx\n'), 'from'), false, 'none unless it says so');
  const [listed] = inboxListing(
    [{ file: card.file, text: '---\nkind: step\nfrom: a-1x2y\n---\nx\n' }],
    [],
    undefined,
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.deepEqual(listed.from, ['a-1x2y']);

  const set = fromText(card, ['c-5v6u']);
  assert.equal(set, '---\nkind: workflow\nworkflow: build\nfrom: c-5v6u\n---\nCache the views.\n');
  assert.equal(fromText(card, []), '---\nkind: workflow\nworkflow: build\n---\nCache the views.\n', 'taken back: the line goes');
});

/** What the store and git say of the cards waited on: each card of `cards` known, with its runs, their landing and their hand-offs. */
const waitingOver = (
  cards: Readonly<Record<string, { runs?: { id: string; released: boolean }[]; onward?: string[] }>>,
  phases: Readonly<Record<string, CardRun['phase']>> = {},
) =>
  ({
    look: (name: string) => {
      const c = cards[name];
      return c === undefined ? { known: false, runs: [], onward: [] } : { known: true, runs: c.runs ?? [], onward: c.onward ?? [] };
    },
    phaseOf: (id: string) => phases[id],
  }) satisfies Waiting;

describe('`after:` names the cards a card waits on: read, written back, listed with each card not released, and passed over by the queue and the triggers', () => {
  const A = '---\nkind: workflow\nworkflow: dev\nfactory: f\n---\nFirst.\n';
  const B = '---\nkind: workflow\nworkflow: dev\nfactory: f\nqueued: 2026-09-16T09:00:00.000Z\nafter: a-1x2y\n---\nSecond.\n';
  const files = [
    { file: 'a-1x2y.md', text: A },
    { file: 'b-3z4w.md', text: B },
  ];

  test('read in the order written, and written back by every rewrite of the card', () => {
    const card = read('---\nkind: workflow\nworkflow: dev\nafter: a-1x2y,  b-3z4w\n---\nCache the views.\n');
    assert.deepEqual(card.after, ['a-1x2y', 'b-3z4w']);
    assert.match(fromText(card, ['r-1']), /^after: a-1x2y, b-3z4w$/m);
    assert.equal(Object.hasOwn(read('---\nkind: workflow\nworkflow: dev\n---\nx\n'), 'after'), false, 'none unless it says so');
    assert.deepEqual(
      parseInboxCard('d.md', ideaCard('the idea', 'Show it.', { after: ['a-1x2y'] }).text).after,
      ['a-1x2y'],
      'given at a filing',
    );
  });

  test('a hand-queued card whose named card is not released is listed waiting on it, at no place in the queue, and the tick starts none of it', () => {
    const listing = inboxListing(files, [], new Map(), new Map(), undefined, waitingOver({ 'a-1x2y': {} }), new Map());
    const b = listing.find((l) => l.name === 'b-3z4w');
    assert.deepEqual(b?.waits, [{ card: 'a-1x2y', kind: 'waiting', state: 'filed', stalled: false }]);
    assert.equal(b?.queued?.place, null, 'no place in the queue while it waits');
    assert.deepEqual(queueOrder(listing), []);
    assert.equal(nextQueued(listing, '/repo'), undefined);
  });

  test('once the named card is released, it waits on nothing and takes its place', () => {
    const released = waitingOver({ 'a-1x2y': { runs: [{ id: 'a-run', released: true }] } }, { 'a-run': 'succeeded' });
    const runs: CardRun[] = [{ id: 'a-run', from: { inbox: 'a-1x2y' }, phase: 'succeeded' }];
    const b = inboxListing(files, runs, new Map(), new Map(), undefined, released, new Map()).find((l) => l.name === 'b-3z4w');
    assert.equal(b?.waits, undefined);
    assert.equal(b?.queued?.place, 1);
  });

  test('handed nothing of the store, no card waits', () => {
    assert.equal(
      inboxListing(files, [], undefined, undefined, undefined, undefined, new Map()).find((l) => l.name === 'b-3z4w')?.queued?.place,
      1,
    );
  });

  test('a card a trigger selects is listed with its waits, neither queued nor clashing, until they land', () => {
    const t: Triggering = {
      triggers: [
        { factory: 'f', name: 'one', selector: 'factory=f', target: { kind: 'Workflow', name: 'dev' } },
        { factory: 'f', name: 'two', selector: 'factory=f', target: { kind: 'Workflow', name: 'other' } },
      ],
      filedAt: () => '2026-09-16T08:00:00.000Z',
    };
    const C = '---\nkind: step\nfactory: f\nafter: a-1x2y\n---\nThird.\n';
    const [, c] = inboxListing(
      [files[0], { file: 'c-5v6u.md', text: C }],
      [],
      new Map(),
      new Map(),
      t,
      waitingOver({ 'a-1x2y': {} }),
      new Map(),
    );
    assert.equal(c.queued, undefined);
    assert.equal(c.clash, undefined);
    assert.equal(c.waits?.length, 1);
  });

  test('a wait on a card whose run ended unreleased, on a name the store does not know, and on a cycle, is stalled', () => {
    const ended = waitingOver({ 'a-1x2y': { runs: [{ id: 'a-run', released: false }] } }, { 'a-run': 'failed' });
    const runs: CardRun[] = [{ id: 'a-run', from: { inbox: 'a-1x2y' }, phase: 'failed' }];
    const b = inboxListing(files, runs, new Map(), new Map(), undefined, ended, new Map()).find((l) => l.name === 'b-3z4w');
    assert.deepEqual(b?.waits, [{ card: 'a-1x2y', kind: 'waiting', state: 'failed', stalled: true }]);

    const missing = inboxListing([files[1]], [], new Map(), new Map(), undefined, waitingOver({}), new Map());
    assert.deepEqual(missing[0].waits, [{ card: 'a-1x2y', kind: 'missing', stalled: true }]);

    const cycle = [
      { file: 'a-1x2y.md', text: '---\nkind: step\nafter: b-3z4w\n---\nFirst.\n' },
      { file: 'b-3z4w.md', text: '---\nkind: step\nafter: a-1x2y\n---\nSecond.\n' },
    ];
    const both = inboxListing(cycle, [], new Map(), new Map(), undefined, waitingOver({ 'a-1x2y': {}, 'b-3z4w': {} }), new Map());
    assert.deepEqual(
      both.map((l) => l.waits),
      [
        [{ card: 'b-3z4w', kind: 'cycle', cycle: ['a-1x2y', 'b-3z4w', 'a-1x2y'], stalled: true }],
        [{ card: 'a-1x2y', kind: 'cycle', cycle: ['b-3z4w', 'a-1x2y', 'b-3z4w'], stalled: true }],
      ],
    );
  });

  test("a door-routed card waits at the card its run passed the work on to, with that card's state", () => {
    const routed = waitingOver(
      { 'a-1x2y': { runs: [{ id: 'a-run', released: false }], onward: ['a2-7q8r'] }, 'a2-7q8r': {} },
      { 'a-run': 'succeeded' },
    );
    const runs: CardRun[] = [{ id: 'a-run', from: { inbox: 'a-1x2y' }, phase: 'succeeded' }];
    const listed = inboxListing([...files, { file: 'a2-7q8r.md', text: A }], runs, new Map(), new Map(), undefined, routed, new Map());
    assert.deepEqual(listed.find((l) => l.name === 'b-3z4w')?.waits, [
      { card: 'a-1x2y', kind: 'waiting', at: 'a2-7q8r', state: 'filed', stalled: false },
    ]);
  });

  test('`nemia get cards` says each wait: the card, where its work stands and its state, and what to type where only a person can release it', () => {
    const lineOf = (w: ListedWait) =>
      inboxLines([{ ...inboxListing([files[1]], [], undefined, undefined, undefined, undefined, new Map())[0], waits: [w] }])[0];
    assert.match(
      lineOf({ card: 'a-1x2y', kind: 'waiting', at: 'a2-7q8r', state: 'running', stalled: false }),
      /waiting on a-1x2y at a2-7q8r \(running\)/,
    );
    assert.doesNotMatch(lineOf({ card: 'a-1x2y', kind: 'waiting', state: 'running', stalled: false }), /needs you/);
    const stalled = lineOf({ card: 'a-1x2y', kind: 'waiting', state: 'failed', stalled: true });
    assert.match(stalled, /needs you/);
    assert.match(stalled, /nemia inbox resend a-1x2y/);
    assert.match(stalled, /nemia release <the run of a-1x2y>/);
    assert.match(stalled, /nemia edit cards\/b-3z4w/);
    assert.match(stalled, /nemia start b-3z4w/);
    assert.match(lineOf({ card: 'a-1x2y', kind: 'missing', stalled: true }), /waiting on a-1x2y \(no such card\)/);
    assert.match(
      lineOf({ card: 'a-1x2y', kind: 'cycle', cycle: ['b-3z4w', 'a-1x2y', 'b-3z4w'], stalled: true }),
      /b-3z4w → a-1x2y → b-3z4w/,
    );
  });
});

test("`labels:` is a card's map of a person's labels: read as a map, listed, selectable beside workflow and factory, shown on request, written back with every other key kept", () => {
  const card = read('---\nkind: workflow\nworkflow: build\nlabels:\n  team: core\n  area: inbox\n---\nCache the views.\n');
  assert.deepEqual(card.labels, { team: 'core', area: 'inbox' });
  assert.deepEqual(read('---\nkind: step\nlabels: { team: core }\n---\nx\n').labels, { team: 'core' }, 'in flow form too');
  assert.equal(Object.hasOwn(read('---\nkind: workflow\nworkflow: dev\n---\nx\n'), 'labels'), false, 'none unless it says so');

  const [listed, bare] = inboxListing(
    [
      { file: 'a-1x2y.md', text: '---\nkind: workflow\nworkflow: build\nfactory: acme\nlabels: { team: core }\n---\nCache the views.\n' },
      { file: 'b-3z4w.md', text: 'Show the flag.\n' },
    ],
    [],
    undefined,
    undefined,
    undefined,
    undefined,
    new Map(),
  );
  assert.deepEqual([listed.labels, bare.labels], [{ team: 'core' }, {}], 'an entry carries its person labels, none as {}');
  assert.deepEqual(cardLabels(listed), { team: 'core', workflow: 'build', factory: 'acme' });
  assert.deepEqual(cardLabels(bare), { factory: 'default' }, 'only the keys the card sets, and the default factory it starts in');

  const plain = inboxLines([listed, bare]);
  assert.deepEqual(inboxLines([listed, bare], false, {}), plain, 'no flag: the lines as before');
  assert.equal(
    plain.some((line) => line.includes('team')),
    false,
  );
  const shown = inboxLines([listed, bare], false, { showLabels: true, columns: ['team', 'area'] });
  assert.ok(shown[0]?.endsWith('  labels: factory=acme,team=core,workflow=build  team: core  area: <none>'), shown[0]);
  assert.ok(shown[1]?.endsWith('  labels: factory=default  team: <none>  area: <none>'), shown[1]);

  const text = '---\nkind: workflow\n# what runs it\nworkflow: build\nfrom: a-1x2y\n---\nCache the views.\n\nBetween passes.\n';
  const relabelled = labelledText(read(text), { team: 'core' });
  assert.equal(relabelled, '---\nkind: workflow\nworkflow: build\nfrom: a-1x2y\nlabels:\n  team: core\n---\nCache the views.\n\nBetween passes.\n');
  assert.deepEqual(read(relabelled), { ...read(text), labels: { team: 'core' } }, 'every other key and the body kept');
  assert.equal(labelledText(read(relabelled), {}), '---\nkind: workflow\nworkflow: build\nfrom: a-1x2y\n---\nCache the views.\n\nBetween passes.\n');
  assert.deepEqual(read(fromText(read(relabelled), ['c-5v6u'])).labels, { team: 'core' }, '`from:` written keeps them');
  assert.match(ideaCard('the idea', 'x', { labels: { team: 'core' } }).text, /labels:\n {2}team: core\n/, 'filed with them');
});

/** Refused as `Invalid`, exit 2, its words naming each of `facts`: the file or idea, the key at fault, the fix. */
const refusedNaming =
  (...facts: string[]) =>
  (err: Error & { exitCode?: number; _tag?: string }) => {
    assert.deepEqual([err._tag, err.exitCode], ['Invalid', 2], err.message);
    names(err.message, ...facts);
    return true;
  };

describe("REFUSED by name at shipped defaults: `parseInboxCard` refuses a card's keys — one it does not have, one with no value or set twice, a value it does not take — an empty body and a frontmatter that never closes", () => {
  const F = 'cache-the-views-k2q9.md';
  const rows: Record<string, [text: string, facts: string[]]> = {
    'a key it does not have, naming the keys it has': [
      '---\nkind: workflow\nworkflow: dev\nharness: codex\n---\nx\n',
      [F, '`harness`', 'workflow, repo, queued, gate, model, factory, from, after', 'Correct the spelling or delete the line'],
    ],
    'a key spelt as another': ['---\nkind: step\nrepos: /home/me/code/app\n---\nx\n', [F, '`repos`']],
    'a misspelt `factory`': ['---\nkind: step\nfactry: shop\n---\nx\n', [F, '`factry`', 'workflow, repo, queued, gate, model, factory,']],
    '`after:` with a blank card': ['---\nkind: step\nafter: a-1x2y,\n---\nx\n', [F, '`after: a-1x2y,`', 'comma-separated', 'Correct the line.']],
    "`after:` a name that is no card's": ['---\nkind: step\nafter: ../up\n---\nx\n', [F, '`after: ../up`', "is not a card's name"]],
    '`after:` naming a card twice': ['---\nkind: step\nafter: a-1x2y, a-1x2y\n---\nx\n', [F, 'names a-1x2y twice']],
    '`after:` naming the card itself': ['---\nkind: step\nafter: cache-the-views-k2q9\n---\nx\n', [F, 'names the card itself', 'cache-the-views-k2q9']],
    '`workflow:` with no value': ['---\nkind: workflow\nworkflow:\n---\nx\n', [F, '`workflow` has no value', 'Delete the line']],
    '`repo:` with nothing but spaces': ['---\nkind: step\nrepo:   \n---\nx\n', [F, '`repo` has no value']],
    '`gate:` with no value': ['---\nkind: step\ngate:\n---\nx\n', [F, '`gate` has no value']],
    '`factory:` with no value': ['---\nkind: step\nfactory:\n---\nx\n', [F, '`factory` has no value']],
    '`repo:` twice': ['---\nkind: step\nrepo: /home/me/code/app\nrepo: /home/me/code/other\n---\nx\n', [F, '`repo` is set twice']],
    '`gate:` twice': ['---\nkind: step\ngate: plan\ngate: review\n---\nx\n', [F, '`gate` is set twice']],
    '`factory:` twice': ['---\nkind: step\nfactory: shop\nfactory: nemia\n---\nx\n', [F, '`factory` is set twice']],
    '`queued:` twice': [
      '---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T10:00:00.000Z\nqueued: 2026-09-16T11:00:00.000Z\n---\nx\n',
      ['`queued` is set twice'],
    ],
    'an empty body': ['---\nkind: workflow\nworkflow: dev\n---\n', [F, 'the body is empty']],
    'nothing but spaces': ['   \n', [F, 'the body is empty']],
    'a line that is not `key: value`, by its line': ['---\nkind: step\nworkflow dev\n---\nx\n', [`${F}:2: `]],
    'a frontmatter that never closes': [
      '---\nkind: workflow\nworkflow: dev\nCache the views.\n',
      [F, 'the frontmatter', 'never closes', 'a line that is just `---`'],
    ],
    '`gate:` naming more than one step': [
      '---\nkind: workflow\nworkflow: dev\ngate: plan, review\n---\nx\n',
      [F, '`gate: plan, review`', 'names more than one step', `nemia start <inbox>/${F}`, '--gate <step>.'],
    ],
    '`model:` a pair with no model': ['---\nkind: workflow\nworkflow: dev\nmodel: implement=\n---\nx\n', [F, '`model: implement=`']],
    '`model:` a step named twice': ['---\nkind: workflow\nworkflow: dev\nmodel: implement=fable, implement=opus\n---\nx\n', [F, 'implement twice']],
    "`gate:` a step's own `true`": [
      '---\nkind: workflow\nworkflow: dev\ngate: true\n---\nx\n',
      [F, '`gate: true`', '`gate: plan`', 'Name the step, or delete the line.'],
    ],
    "`factory:` not a factory's name": [
      '---\nkind: step\nfactory: Pipao\n---\nx\n',
      [F, '`factory: Pipao`', "`Pipao` is not a factory's name", 'pipao, say', 'nemia get factories'],
    ],
    '`queued:` with no `workflow:`': [
      '---\nkind: step\nrepo: /home/me/code/app\nqueued: 2026-09-16T10:00:00.000Z\n---\nx\n',
      [
        F,
        '`queued:` with no `workflow:`',
        'Write `workflow:`, or delete the `queued:` line',
        'nemia inbox queue cache-the-views-k2q9 --workflow <w>',
      ],
    ],
    '`from:` with a blank run': ['---\nkind: step\nfrom: a-1x2y, \n---\nx\n', ['`from:` names runs by id, comma-separated']],
    '`from:` naming a run twice': ['---\nkind: step\nfrom: a-1x2y, a-1x2y\n---\nx\n', ['names a-1x2y twice']],
    '`labels:` that is not a map': ['---\nkind: step\nlabels: team\n---\nx\n', [F, '`labels`', 'team: core']],
    '`labels:` with no value': ['---\nkind: step\nlabels:\n---\nx\n', [F, '`labels`']],
    '`labels:` holding a list': ['---\nkind: step\nlabels: { team: [a, b] }\n---\nx\n', [F, '`labels`', 'team']],
    '`labels:` with a reserved key': ['---\nkind: step\nlabels: { reason: x }\n---\nx\n', [F, 'reason']],
    '`labels:` with a closed key': ['---\nkind: step\nlabels: { workflow: x }\n---\nx\n', [F, 'workflow']],
    '`labels:` with a key whose prefix is no DNS subdomain': ['---\nkind: step\nlabels: { A/b: x }\n---\nx\n', [F, '"A/b"', 'DNS subdomain']],
    '`labels:` twice': ['---\nkind: step\nlabels: { a: x }\nlabels: { b: y }\n---\nx\n', [F, '`labels` is set twice']],
  };
  for (const [name, [text, facts]] of Object.entries(rows)) test(name, () => assert.throws(() => read(text), refusedNaming(...facts)));
  test('`queued:` that is not a time — a word, a day, a space, an offset, no such day, a number', () => {
    for (const bad of ['tomorrow', '2026-09-16', '2026-09-16 10:00:00', '2026-09-16T10:00:00+02:00', '2026-13-40T10:00:00.000Z', '1'])
      assert.throws(
        () => read(`---\nkind: workflow\nworkflow: dev\nqueued: ${bad}\n---\nx\n`),
        refusedNaming(
          F,
          `\`queued: ${bad}\` is not a time`,
          '`queued: 2026-09-16T10:00:00.000Z`',
          'nemia inbox queue cache-the-views-k2q9.',
        ),
        bad,
      );
  });
});

describe('REFUSED by name at shipped defaults: `ideaCard` refuses what `nemia inbox add` is given — nothing in the idea, a card with a key it does not keep, a key given empty or on two lines, a path to a workflow, a retired repo:', () => {
  const rows: Record<string, [thrown: () => unknown, facts: string[]]> = {
    'an empty body in a file': [() => ideaCard('./empty.md', '---\nkind: workflow\nworkflow: dev\n---\n', {}), ['./empty.md: the body is empty']],
    '`after:` in a file naming a card twice': [
      () => ideaCard('./ideas/d.md', '---\nkind: workflow\nworkflow: dev\nafter: b-1x2y, b-1x2y\n---\nShow the flag.\n', {}),
      ['./ideas/d.md: `after: b-1x2y, b-1x2y`', 'names b-1x2y twice'],
    ],
    'an `after` given naming a card twice': [() => ideaCard('the idea', 'x', { after: ['b-1x2y', 'b-1x2y'] }), ['names b-1x2y twice']],
    '`queued:` carried in by a file': [
      () => ideaCard('./idea.md', '---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T10:00:00.000Z\n---\nCache the views.\n', {}),
      ['./idea.md: `queued`', 'Delete the line and file the idea', 'nemia inbox queue <name>.'],
    ],
    '`repo:` twice in a file': [
      () => ideaCard('./d.md', '---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/app\nrepo: /home/me/code/app\n---\nx\n', {}),
      ['./d.md: `repo` is set twice'],
    ],
    '`repo:` in a file, retired': [
      () => ideaCard('./d.md', '---\nkind: workflow\nworkflow: dev\nrepo: /home/me/code/app\n---\nx\n', {}),
      ['./d.md: `repo: /home/me/code/app`', 'nemia edit factories/<factory>', 'Nothing was filed.'],
    ],
    'a workflow given empty': [() => ideaCard('the idea', 'x', { workflow: '' }), ['the idea: `workflow` has no value']],
    'a workflow given as a path': [() => ideaCard('the idea', 'x', { workflow: './flows/dev' }), ['./flows/dev', 'Nothing was filed.']],
    'a workflow given on two lines': [
      () => ideaCard('the idea', 'x', { workflow: 'dev\nharness: codex' }),
      ['the idea: the workflow given, "dev\\nharness: codex"', 'is more than one line', 'Give the one line it names.'],
    ],
    "a factory given that is not a factory's name, refused as the card would be": [
      () => ideaCard('the idea', 'x', { factory: 'my factory' }),
      ['the idea: `factory: my factory`', "`my factory` is not a factory's name"],
    ],
    'a factory given on two lines': [
      () => ideaCard('the idea', 'x', { factory: 'shop\nqueued: 2026-09-16T10:00:00.000Z' }),
      ['the idea: the factory given, ', 'is more than one line', "a card's factory: is one"],
    ],
  };
  for (const [name, [thrown, facts]] of Object.entries(rows)) test(name, () => assert.throws(thrown, refusedNaming(...facts)));
  test('nothing in the idea — empty, spaces, blank lines', () => {
    for (const text of ['', '   ', '\n\n'])
      assert.throws(
        () => ideaCard('the idea', text, {}),
        refusedNaming(
          'nemia inbox add takes the idea, ',
          'the idea has nothing in it',
          'nemia inbox add "<idea>"',
          'nemia inbox add ./idea.md',
          'Nothing was filed.',
        ),
        JSON.stringify(text),
      );
  });
});

describe('REFUSED by name at shipped defaults: `inboxNameRefusal` refuses a name that would leave the inbox, a hidden file, and no name at all', () => {
  beforeAll(() => {
    for (const name of ['../runs/r-1', '..', '.', 'drafts/idea', '/etc/passwd', 'a\\b', 'a\0b'])
      rows[`a name that leaves the inbox: ${JSON.stringify(name)}`] = [
        name,
        [`\`${name}\` is not a card's name`, 'no slash', 'not . or ..'],
      ];
  });
  const rows: Record<string, [name: string, facts: string[] | undefined]> = {
    'a name of the inbox passes': ['cache-the-views-k2q9', undefined],
    'two dots inside a name stay in the folder': ['a..b', undefined],
    'a hidden file': [
      '.cache-the-views-k2q9',
      ["`.cache-the-views-k2q9` is not a card's name", 'a hidden file', 'nemia get cards lists none'],
    ],
    'no name': ['', ['this name is empty', 'nemia get cards lists it']],
    'a blank name': ['  ', ['this name is empty']],
  };
  for (const [row, [name, facts]] of Object.entries(rows))
    test(row, () => {
      const said = inboxNameRefusal(name);
      if (facts === undefined) assert.equal(said, undefined);
      else names(said, ...facts);
    });
});

describe('REFUSED by name at shipped defaults: `queueRefusal` refuses a card with no workflow and none given, one already queued, and one a run was started from', () => {
  const where = '/home/me/.agent-workflows/inbox/cache-the-views-k2q9.md';
  const card = read('---\nkind: step\nrepo: /home/me/code/app\n---\nCache the views.\n');
  const queued = read('---\nkind: workflow\nworkflow: dev\nqueued: 2026-09-16T10:00:00.000Z\n---\nCache the views.\n');
  const rows: Record<string, [said: () => string | undefined, facts: string[] | undefined]> = {
    'a card with no workflow, given one, queues': [() => queueRefusal(card, where, [], null, 'dev'), undefined],
    'a card with its workflow queues': [() => queueRefusal(read('---\nkind: workflow\nworkflow: dev\n---\nx\n'), where, [], null), undefined],
    'no workflow and none given': [
      () => queueRefusal(card, where, [], null),
      ['cache-the-views-k2q9.md: no workflow', 'nemia inbox queue cache-the-views-k2q9 --workflow <w>'],
    ],
    'already queued, at its place': [
      () => queueRefusal(queued, where, [], 2),
      [
        'cache-the-views-k2q9.md: already queued',
        '2026-09-16T10:00:00.000Z',
        '2 in the queue',
        'nemia inbox queue cache-the-views-k2q9 --off.',
      ],
    ],
    'started already': [
      () => queueRefusal(card, where, ['cache-the-views-ab12'], null, 'dev'),
      ['cache-the-views-k2q9.md: this card was started as cache-the-views-ab12', `nemia inbox add ${where}`],
    ],
  };
  for (const [row, [said, facts]] of Object.entries(rows))
    test(row, () => (facts === undefined ? assert.equal(said(), undefined) : names(said(), ...facts)));
});

describe('REFUSED: `queueFactoryRefusal` refuses a card that names no factory, naming those on file or how one is filed, and one that names default whatever is allowed — a card of a factory passes, and one of none where unfactored starts are allowed', () => {
  beforeAll(() => {
    for (const allowed of [false, true]) {
      rows[`default, unfactored starts ${allowed ? '' : 'not '}allowed`] = [
        () => queueFactoryRefusal({ name: 'a', factory: 'default' }, file, ['shop'], allowed),
        ['`default` is the default factory', `\`factory: <name>\` in ${file}`, 'one of shop.', 'Nothing was queued.'],
      ];
      rows[`a card of a factory, unfactored starts ${allowed ? '' : 'not '}allowed`] = [
        () => queueFactoryRefusal({ name: 'a', factory: 'shop' }, file, ['shop'], allowed),
        null,
      ];
    }
  });
  const file = '/s/inbox/a.md';
  const loose = { name: 'a', factory: undefined };
  const rows: Record<string, [said: () => string | null, facts: string[] | null]> = {
    'no factory, with factories on file': [
      () => queueFactoryRefusal(loose, file, ['shop', 'abc'], false),
      [file, 'names no factory', '`factory: <name>`', 'one of abc, shop', 'nemia inbox queue a.', 'Nothing was queued.'],
    ],
    'no factory, and none on file': [
      () => queueFactoryRefusal(loose, file, [], false),
      ['nemia factory add <name> --volume <root>:rw', 'nemia inbox queue a.', 'Nothing was queued.'],
    ],
    'no factory, where unfactored starts are allowed': [() => queueFactoryRefusal(loose, file, ['shop'], true), null],
  };
  for (const [row, [said, facts]] of Object.entries(rows))
    test(row, () => {
      const got = said();
      if (facts === null) return assert.equal(got, null);
      names(got, ...facts);
      assert.equal(got!.includes('Nothing was started'), false, 'a queue says nothing of a start');
    });
});

test("cardOrWhy: a card that reads is answered, one that does not answers why in its refusal's words, naming the file", () => {
  const file = 'cache-the-views-k2q9.md';
  const good = cardOrWhy(file, '---\nkind: workflow\nworkflow: dev\n---\nCache the views.\n');
  assert.ok('card' in good);
  assert.equal(good.card.workflow, 'dev');
  const bad = cardOrWhy(file, '---\nkind: step\nnot-a-key: x\n---\nCache the views.\n');
  assert.ok('why' in bad);
  assert.ok(bad.why.includes(file), bad.why);
  assert.throws(
    () => parseInboxCard(file, '---\nkind: step\nnot-a-key: x\n---\nCache the views.\n'),
    (err: unknown) => err instanceof Error && err.message === bad.why,
  );
});
