/**
 * The board's agent components (`src/components/agent/`), rendered to markup as a server renders them: what a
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
import { stepFilesQuery } from '../src/lib/api/steps.ts';
import { NOTHING_BESIDE } from '../src/lib/api/library.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readsOf } from './run.fixture.ts';
import './tsx.ts';
import { at, routedWith, runWith, textsOf, withClient } from './markup.fixture.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
type RunDetail = import('../src/lib/runView.ts').RunDetail;
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');

/** A dry run nothing here asks: a form drawn once types no view. */
const unjudged = async () => ({ kind: 'unread' as const });

test("an agent's form shows its card read-only, generated from its skills: an entry each, no field to edit it, and the package's refusal where none can be made", async () => {
  const { AgentForm } = await import('../src/components/agent/AgentForm.tsx');
  const agent = {
    name: 'scribe',
    from: 'user' as const,
    dir: '/store/agents',
    file: '/store/agents/scribe.md',
    role: null,
    description: 'Writes notes.',
    keys: { tools: 'Read, Skill' },
    body: 'Write.\n',
    beside: NOTHING_BESIDE,
    skills: 'write-a-note, file-it',
    harnessPrompt: null,
    mcp: null,
    overridable: null,
    given: [],
    source: '',
    version: 'v1',
    usedBy: [],
    fills: [],
    error: null,
    untried: null,
    cardError: null,
    card: [
      { id: 'write-a-note', name: 'Write a note', description: 'Writes the notes of a change.', tags: ['note', 'docs'] },
      { id: 'file-it', name: 'File it away', description: 'Files a note where it belongs.', tags: ['file-it'] },
    ],
  };
  const form = (listing: typeof agent | null, refusal: string | null = null) =>
    withClient(createElement(AgentForm, { listing, keyForm: undefined, saving: false, refusal, onSave: () => {}, check: unjudged }));
  const html = form(agent);
  assert.deepEqual(
    [...html.matchAll(/data-agent-skill="([^"]+)"/g)].map((m) => m[1]),
    ['write-a-note', 'file-it'],
    'an entry for each skill, in its order',
  );
  assert.ok(textsOf(html).includes('Write a note') && textsOf(html).includes('Files a note where it belongs.'));
  assert.doesNotMatch(html, /Card file|Its card|skills\.json/, 'no field edits it, and no card file is named');
  assert.match(html, /title="Generated from its skills&#x27; SKILL\.md files\."/);
  const refused = form({
    ...agent,
    card: null,
    cardError: 'agents/scribe.md gives the skill `file-it`, and no skills folder has it',
  } as never);
  assert.match(refused, /data-card-error/);
  assert.ok(textsOf(refused).some((t) => t.startsWith('agents/scribe.md gives the skill `file-it`, and no skills folder has it')));
  assert.doesNotMatch(refused, /data-agent-skill/);
  const unsaved = form(agent, 'Its file moved.');
  assert.match(unsaved, />Instructions<\/label>.*Its file moved\..*>Save</s, 'a refused save is said after the last field and before Save');
  assert.match(form(null), /data-card-generated[^>]*>[^<]*Shown once saved\./, 'a new agent has no card until it is saved');
});

const PLACES = [
  {
    from: 'user',
    dir: '/store/workflows/skills',
    skills: [
      {
        name: 'write-a-note',
        from: 'user',
        dir: '/store/workflows/skills/write-a-note',
        entry: { id: 'write-a-note', name: 'Write a note', description: 'Writes the notes of a change.', tags: ['note'] },
        error: null,
        preload: false,
        cost: { preload: false, listed: 12, body: 340, perTurn: 12 },
        usedBy: ['scribe'],
        found: null,
      },
    ],
  },
  {
    from: 'repo',
    dir: '/repo/.claude/skills',
    skills: [
      {
        name: 'scratch',
        from: 'repo',
        dir: '/repo/.claude/skills/scratch',
        entry: null,
        error: '/repo/.claude/skills/scratch/SKILL.md has no frontmatter',
        preload: false,
        cost: { preload: false, listed: 3, body: 9, perTurn: 3 },
        usedBy: [],
        found: null,
      },
      {
        name: 'ask-first',
        from: 'repo',
        dir: '/repo/.claude/skills/ask-first',
        entry: { id: 'ask-first', name: 'Ask first', description: 'Asks before it acts.', tags: ['ask-first'] },
        error: null,
        preload: true,
        cost: { preload: true, listed: 8, body: 1200, perTurn: 1208 },
        usedBy: [],
        found: null,
      },
    ],
  },
  { from: 'builtin', dir: '/hkb/workflows/skills', skills: [] },
];

/** An agent's form of yours with the skill list read already, as the picker reads it, inside a router: a given skill links to its page. */
async function agentFormWith(listing: Record<string, unknown>) {
  const { AgentForm } = await import('../src/components/agent/AgentForm.tsx');
  const { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } = await import('@tanstack/react-router');
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() });
  const client = new QueryClient();
  client.setQueryData(['skills'], PLACES);
  const form = createElement(AgentForm, {
    listing: listing as never,
    keyForm: undefined,
    saving: false,
    refusal: null,
    onSave: () => {},
    check: unjudged,
  });
  return renderToStaticMarkup(
    // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
    createElement(RouterContextProvider, { router, children: createElement(QueryClientProvider, { client }, form) }),
  );
}

const composing = {
  name: 'scribe',
  from: 'user',
  dir: '/store/agents',
  file: '/store/agents/scribe.md',
  role: null,
  description: 'Writes notes.',
  keys: { tools: 'Read' },
  body: 'Write.\n',
  beside: NOTHING_BESIDE,
  skills: 'write-a-note, ask-first, gone',
  harnessPrompt: null,
  mcp: null,
  source: '',
  version: 'v1',
  usedBy: [],
  fills: [],
  error: null,
  untried: null,
  cardError: null,
  card: null,
  given: [
    {
      name: 'gone',
      from: null,
      foundIn: null,
      entry: null,
      error: 'No skills folder has `gone` — looked in /store/workflows/skills, /repo/.claude/skills.',
      preload: false,
      cost: null,
    },
  ],
};

test("a skill an agent gives named with its folder links to its page as written; one a dependency ships is the repository's, with the folder it is read from and no link; one found nowhere still says so", async () => {
  const { GivenSkills } = await import('../src/components/agent/AgentParts.tsx');
  const rows = [
    { ...composing.given[0], name: 'apps/site:lay-out', from: 'repo' as const, foundIn: 'apps/site/.claude/skills/lay-out', error: null },
    { ...composing.given[0], name: 'vendor-tips', foundIn: 'node_modules/vendor/skills/vendor-tips', error: null },
    { ...composing.given[0] },
  ];
  const html = await routedWith(createElement(GivenSkills, { rows, none: 'None.' }));
  const [named, shipped] = html.split('data-given-skill="vendor-tips"');
  assert.match(named, /href="[^"]*\/skills\/[^"]*apps%2Fsite(?::|%3A)lay-out[^"]*"/);
  assert.match(named, /data-skill-from="repo">this repository</);
  const [folder, gone] = shipped.split('data-given-skill="gone"');
  assert.match(folder, /<span[^>]*font-mono[^>]*>vendor-tips<\/span>/);
  assert.match(folder, /class="[^"]*bg-surface-container-highest text-on-surface-variant[^"]*" data-skill-from="folder">this repository</);
  assert.match(folder, /data-found-in[^>]*>Read from\s*<code[^>]*>node_modules\/vendor\/skills\/vendor-tips<\/code>/);
  assert.doesNotMatch(folder, /data-skill-link|href="\/agents\/skills\/|not found/);
  assert.match(gone, /data-skill-from="none"[^>]*>not found</);
  assert.doesNotMatch(gone, /data-found-in/);
});

test('an agent of yours lists the skills it gives, each with where it is found and what it costs a turn, and a Remove each; one found nowhere says so', async () => {
  const html = await agentFormWith(composing);
  assert.deepEqual(
    [...html.matchAll(/data-given-skill="([^"]+)"/g)].map((m) => m[1]),
    ['write-a-note', 'ask-first', 'gone'],
    'in the order its line gives them',
  );
  assert.deepEqual(
    [...html.matchAll(/data-skill-from="([^"]+)"/g)].map((m) => m[1]),
    ['user', 'repo', 'none'],
  );
  assert.deepEqual(
    [...html.matchAll(/href="([^"]+)"[^>]*data-skill-link="([^"]+)"|data-skill-link="([^"]+)"[^>]*href="([^"]+)"/g)].map(
      (m) => m[1] ?? m[4],
    ),
    ['/agents/skills/user/write-a-note', '/agents/skills/repo/ask-first'],
    'each found skill links to its page, where it is found; the one found nowhere has no page',
  );
  const texts = textsOf(html);
  assert.ok(texts.includes('about 12 tokens a turn, 340 more when loaded'), texts.join(' | '));
  assert.ok(texts.includes('loaded every turn — about 1,208 tokens (cached)'), 'a preloaded skill costs its body every turn');
  assert.ok(
    texts.some((t) => t.startsWith('No skills folder has `gone`')),
    "the one found nowhere says why, in the api's words",
  );
  assert.equal([...html.matchAll(/aria-label="Remove [^"]+"/g)].length, 3);
  assert.match(html, />Add a skill</);
  assert.doesNotMatch(html, /aria-label="Skills"|placeholder="review-a-change/, 'no field to type the names in');
});

test('an agent whose tools leave out Skill is told so before a save is refused, with the one press that puts it right; one with no tools set is not', async () => {
  assert.match(await agentFormWith(composing), /data-skill-tool-note[\s\S]*Add Skill/);
  assert.doesNotMatch(await agentFormWith({ ...composing, keys: { tools: 'Read, Skill' } }), /data-skill-tool-note/);
  assert.doesNotMatch(
    await agentFormWith({ ...composing, keys: {} }),
    /data-skill-tool-note/,
    'unset, the harness decides, and Skill is among what it allows',
  );
  assert.match(await agentFormWith({ ...composing, keys: { disallowedTools: 'Skill' } }), /Allow Skill/);
  assert.doesNotMatch(
    await agentFormWith({ ...composing, skills: null, given: [] }),
    /data-skill-tool-note/,
    'nor one that gives no skills',
  );
});

test("Claude Code's prompt is a choice of what the agent does, keep drawn chosen when unset, and Only my instructions kept behind For experts", async () => {
  const unset = await agentFormWith({ ...composing, skills: null, given: [] });
  assert.match(
    unset,
    /data-harness-prompt="keep"[^>]*data-selected="true"|data-selected="true"[^>]*data-harness-prompt="keep"/,
    'unset reads as keep',
  );
  const label = unset.match(/<(?:label|span)[^>]*id="([^"]+)"[^>]*>Claude Code&#x27;s prompt<\/(?:label|span)>/)?.[1];
  assert.ok(
    label && new RegExp(`role="radiogroup"[^>]*aria-labelledby="${label}"|aria-labelledby="${label}"[^>]*role="radiogroup"`).test(unset),
    "the choice is labelled Claude Code's prompt, never System prompt",
  );
  assert.doesNotMatch(unset, /System prompt/);
  assert.doesNotMatch(unset, /harnessPrompt:<\/code> —/, 'the label says it: no help line');
  assert.match(unset, /Code and files/);
  assert.match(unset, /No code/);
  assert.match(unset, /For experts/);
  assert.doesNotMatch(unset, /Mine only/, 'the expert choice is not drawn while its fold is shut');
  const replace = await agentFormWith({ ...composing, harnessPrompt: 'replace' });
  assert.match(
    replace,
    /data-harness-prompt="replace"[^>]*data-selected="true"|data-selected="true"[^>]*data-harness-prompt="replace"/,
    'an agent that says replace opens the fold, chosen',
  );
  assert.match(await agentFormWith({ ...composing, harnessPrompt: 'terse' }), /harnessPrompt: terse<\/code>, which is none of these/);
});

test('an agent of yours has its instructions typed in as written', async () => {
  const body = '## Role\n\nYou **write**.';
  const mine = await agentFormWith({ ...composing, body });
  assert.match(mine, /<textarea[^>]*>## Role\n\nYou \*\*write\*\*\.<\/textarea>/);
  assert.doesNotMatch(mine, /data-field-markdown/);
});

const SKILL_DETAIL = {
  skill: PLACES[0].skills[0],
  version: 'v1',
  draft: {
    name: 'write-a-note',
    title: 'Write a note',
    description: 'Writes the notes of a change.',
    tags: ['note'],
    examples: ['Write the notes'],
    preload: false,
    body: 'Write them.\n',
  },
  body: 'Write them.\n',
  users: [{ from: 'user', name: 'scribe' }],
  copyHint: "mkdir -p '/repo/.claude/skills' && cp -r '/store/workflows/skills/write-a-note' '/repo/.claude/skills/'",
  installed: null,
};

async function skillForm(props: Record<string, unknown>) {
  const { SkillForm } = await import('../src/components/agent/SkillForm.tsx');
  return renderToStaticMarkup(createElement(SkillForm, { saving: false, refusal: null, onSave: () => {}, ...props } as never));
}

test("a new skill's form takes its name, title, description, tags, examples and instructions, and creates it", async () => {
  const html = await skillForm({ detail: null });
  assert.match(html, /aria-label="New skill"/);
  for (const label of ['Name', 'Title', 'Description', 'Tags', 'Examples', 'Instructions'])
    assert.match(html, new RegExp(`>${label}</label>`), label);
  assert.doesNotMatch(html, /readonly=""/i, 'every field is to be typed in');
  assert.match(html, />Create skill</);
});

test('a skill of yours is filled from its file, its name set once, and saved', async () => {
  const between = (changed: boolean) => createElement('p', { 'data-between': String(changed) });
  const mine = await skillForm({ detail: SKILL_DETAIL, between });
  assert.match(mine, /readOnly=""[^>]*value="write-a-note"/, 'the name is its folder, and an agent names it by it');
  assert.match(mine, /Writes the notes of a change\./);
  assert.match(mine, />Write them\.\n<\/textarea>/);
  assert.match(mine, /data-between="false"/, 'the switch is told the form holds nothing unsaved');
  assert.match(mine, />Save</);
  assert.equal([...mine.matchAll(/readOnly=""/g)].length, 1, 'of yours, only the name');
});

const tried = (id: string, fields: Record<string, unknown> = {}) => ({
  id,
  try: { agent: 'scribe' },
  createdAt: at,
  moving: false,
  ...fields,
});

/**
 * The reads the Try panel looks for the latest try in, seeded: the runs not finished (`openRunsQuery`, `['runs-open']`), in flight, and
 * the first page of the finished (`finishedPagesQuery`, `['runs-finished', null, 'pages']`).
 */
const triesRead = (open: unknown[], finished: unknown[] = []) =>
  [
    [
      ['runs-open'],
      {
        asOf: at,
        counts: { waiting: 0, inFlight: open.length, onParts: 0, finished: finished.length },
        waiting: [],
        inFlight: open,
        onParts: [],
      },
    ],
    [
      ['runs-finished', null, 'pages'],
      { pages: [{ asOf: at, total: finished.length, runs: finished, continue: null }], pageParams: [null] },
    ],
  ] satisfies Array<[readonly unknown[], unknown]>;

/** The file a try wrote, as a page of its files holds it. */
const NOTE = { path: 'note.md', name: 'note.md', url: '/api/runs/r-t/steps/try/files/note.md', kind: 'text', state: 'kept', size: 120 };

/** A try's run as its page reads it: one step, `try`, filed, with what it spent of its dollar and what its files come to. */
function tryDetail(fields: Record<string, unknown> = {}) {
  const run = runWith(null);
  {
    const made: RunDetail = {
      ...run,
      id: 'r-t',
      repo: null,
      place: 'folder',
      status: 'succeeded',
      try: { agent: 'scribe' },
      holding: null,
      cancelledAt: null,
      steps: [
        {
          ...run.steps[0],
          name: 'try',
          status: 'done',
          taskId: 't-t',
          products: { count: 1, size: 120, gone: 0, deeper: false, error: null },
          spent: { said: '$0.12', usd: 0.12, measured: 1, unmeasured: 0 },
          budget: { usd: 1, said: '$1', of: '$0.12 of $1', over: false },
        },
      ],
      ...fields,
    } as never;
    return made;
  }
}

test('an agent of yours is tried from its page: the fence said in one line, and Try it held until there is a brief', async () => {
  const { TryAgent } = await import('../src/components/agent/TryAgent.tsx');
  const html = await routedWith(createElement(TryAgent, { agent: composing as never }), triesRead([]));
  const texts = textsOf(html);
  assert.ok(texts.includes('Fenced to its own folder: dontAsk, Edit(**), $1 at most.'), texts.join(' | '));
  assert.match(html, /<button(?=[^>]*type="submit")(?=[^>]*disabled="")[^>]*>(?:<[^>]*>)*Try it</, 'no brief, no try');
  assert.match(html, /data-try-held[^>]*>Write a brief to try it on\./);
  assert.doesNotMatch(html, /data-try=/, 'an agent never tried shows no try');
});

test('REFUSED: a second try while one moves — the button is held, and the latest try is drawn: its state, its spend of the dollar, its files and its run', async () => {
  const { TryAgent } = await import('../src/components/agent/TryAgent.tsx');
  const html = await routedWith(createElement(TryAgent, { agent: composing as never }), [
    ...triesRead(
      [tried('r-t', { moving: true, createdAt: '2026-09-25T00:00:00.000Z' }), { ...tried('r-x'), try: null }],
      [tried('r-old', { createdAt: '2026-09-01T00:00:00.000Z' })],
    ),
    ...readsOf(tryDetail({ status: 'running' })),
    [stepFilesQuery('r-t', 'try').queryKey, { pages: [{ count: 1, size: 120, gone: 0, items: [NOTE], next: null }], pageParams: [null] }],
  ]);
  assert.match(html, /data-try-held[^>]*>A try is still running \(r-t\): one at a time\./);
  assert.match(html, /<button(?=[^>]*type="submit")[^>]*disabled=""/);
  assert.match(html, /data-try="r-t"/, 'the newest try of this agent, not the older one');
  assert.match(html, /href="\/runs\/r-t"[^>]*data-try-run="r-t"|data-try-run="r-t"[^>]*href="\/runs\/r-t"/, 'linked to its run');
  assert.match(html, /data-try-status[^>]*>running</);
  assert.match(html, /data-try-spent[\s\S]*\$0\.12 of \$1/, 'what it spent of its budget');
  assert.match(html, /data-try-files[\s\S]*note\.md/);
});

test("a try stopped where no step broke says what stopped it, in its run's own word and with no row of the list, not a bare failed", async () => {
  const { TryAgent } = await import('../src/components/agent/TryAgent.tsx');
  const html = await routedWith(createElement(TryAgent, { agent: composing as never }), [
    ...triesRead([tried('r-t', { status: 'running' })]),
    ...readsOf(tryDetail({ status: 'blocked' })),
  ]);
  assert.match(html, /data-try-status[^>]*>blocked</);
});

test('a try not filed yet says so in place of its files', async () => {
  const { TryRun } = await import('../src/components/agent/TryAgent.tsx');
  const unfiled = tryDetail();
  (unfiled.steps[0] as { taskId: string | null }).taskId = null;
  const html = await routedWith(createElement(TryRun, { id: 'r-t' }), readsOf(unfiled, []));
  assert.match(html, /Not filed yet/);
  assert.doesNotMatch(html, /data-try-files/);
});

test("the repository's agent is not tried: its page says to copy it to yours, with the api's copy into the store it reads", async () => {
  const { TryYours } = await import('../src/components/agent/TryAgent.tsx');
  const copy = "mkdir -p '/tmp/e2e-store/workflows/agents' && cp '/repo/workflows/agents/critic.md' '/tmp/e2e-store/workflows/agents/'";
  const untried = { why: 'Only an agent of yours can be tried — a try runs with no repository. Copy it to yours to try it.', copy };
  const html = renderToStaticMarkup(
    createElement(TryYours, { agent: { ...composing, from: 'repo', file: '/repo/workflows/agents/critic.md', untried } as never }),
  );
  assert.match(html, /data-try-yours/);
  assert.match(html, /Copy it to yours to try it/);
  assert.ok(textsOf(html).includes(copy), `the copy as the api words it, into its own store: ${textsOf(html).join(' | ')}`);
  assert.doesNotMatch(html, /~\/\.agent-workflows/, 'no store the api may not read');
  assert.doesNotMatch(html, />Try it<\/button>/);
});

test("REFUSED: an agent of yours the try's fence does not reach says why in place of the Try it button", async () => {
  const { TryAgent } = await import('../src/components/agent/TryAgent.tsx');
  const why =
    "coder runs on `codex`, and a try is fenced by Claude Code's permission mode — `dontAsk` with `Edit(**)`, in a folder of its own — which codex does not take.";
  const html = await routedWith(
    createElement(TryAgent, { agent: { ...composing, name: 'coder', keys: { harness: 'codex' }, untried: { why, copy: null } } as never }),
    triesRead([]),
  );
  assert.ok(textsOf(html).includes(why), textsOf(html).join(' | '));
  assert.match(html, /data-try-untried/);
  assert.doesNotMatch(html, /data-try-yours/, 'it is yours: nothing to copy');
  assert.doesNotMatch(html, />Try it<\/button>|<textarea/, 'no brief and no button');
});

test("an agent's face is drawn from its name, alive at all times: the same name the same face, another name another, named as a person is", async () => {
  const { AgentFace } = await import('../src/components/look/AgentFace.tsx');
  const { personOf } = await import('../src/lib/agentName.ts');
  const face = (name: string) => renderToStaticMarkup(createElement(AgentFace, { name, size: 16 }));
  const iris = face('iris');
  assert.match(iris, /^<svg [^>]*>/, "an inline drawing, which Blobatar's stylesheet moves");
  assert.doesNotMatch(iris, /<img/, 'no still image');
  const open = /^<svg [^>]*>/.exec(iris)?.[0] ?? '';
  assert.match(open, /role="img"/);
  assert.match(open, /data-agent-face="iris"/);
  assert.match(open, /aria-label="Iris"/, 'a screen reader says its name as a person is named');
  assert.doesNotMatch(open, /aria-hidden="true"/);
  assert.doesNotMatch(iris, /<title>/, 'and no title: the name is no text of the line it stands in, and no tooltip');
  assert.match(iris, /<g class="[^"]*\bmo-root\b[^"]*\bmo-always\b/, 'it moves with nothing hovering it');
  assert.equal(face('iris'), iris, 'the same name draws the same face');
  const drawing = (html: string) => html.replace(/aria-label="[^"]*"/, '').replace(/data-agent-face="[^"]*"/, '');
  assert.notEqual(drawing(face('nora')), drawing(iris), 'another name draws another face, not only another label');
  assert.equal(personOf('iris'), 'Iris');
  assert.equal(personOf('note-writer'), 'Note writer');
});

test('a face that follows the pointer is an inline drawing its driver can move, alive at all times, still named as a person is', async () => {
  const { AgentFace } = await import('../src/components/look/AgentFace.tsx');
  const face = (name: string) => renderToStaticMarkup(createElement(AgentFace, { name, size: 36, follows: true }));
  const iris = face('iris');
  assert.match(iris, /^<svg [^>]*>/, iris);
  assert.doesNotMatch(iris, /<img/, 'no image: a driver moves only an inline drawing');
  const open = /^<svg [^>]*>/.exec(iris)?.[0] ?? '';
  assert.match(open, /role="img"/);
  assert.match(open, /data-agent-face="iris"/);
  assert.match(iris, /^<svg [^>]*><title>Iris<\/title>/, 'its name is its first child, so a screen reader says it');
  assert.match(iris, /class="[^"]*mo-eyes/, 'it has eyes a driver can move');
  assert.match(iris, /<g class="[^"]*\bmo-root\b[^"]*\bmo-always\b/, 'it moves with nothing hovering it');
  assert.equal(face('iris'), iris, 'the same name draws the same face');
  const drawing = (html: string) => html.replace(/<title>[^<]*<\/title>/, '').replace(/data-agent-face="[^"]*"/, '');
  assert.notEqual(drawing(face('nora')), drawing(iris), 'another name draws another face, not only another title');
});

test('REFUSED: a face on a plate stands on its own Blobatar backdrop, not the grey round; one without stays on the grey round', async () => {
  const { AgentFace } = await import('../src/components/look/AgentFace.tsx');
  const backdrop = /<svg [^>]*>(?:<title>[^<]*<\/title>)?<path [^>]*><\/path><g class="mo-root/;
  const plated = renderToStaticMarkup(createElement(AgentFace, { name: 'iris', size: 112, follows: true, plate: true }));
  assert.match(plated, backdrop, 'a backdrop drawn under the face, in its own colours');
  assert.doesNotMatch(plated, /rounded-full|bg-surface-container-highest/, 'and no grey round behind it');
  assert.match(
    plated,
    /^<svg [^>]*class="[^"]*dark:\[&amp;&gt;path\]:opacity-25/,
    "its backdrop, the drawing's one path of its own, dimmed in the dark theme",
  );
  const bare = renderToStaticMarkup(createElement(AgentFace, { name: 'iris', size: 112, follows: true }));
  assert.doesNotMatch(bare, backdrop);
  assert.match(bare, /class="[^"]*rounded-full bg-surface-container-highest/);
  assert.match(
    renderToStaticMarkup(createElement(AgentFace, { name: 'iris', size: 16 })),
    /^<svg [^>]*class="[^"]*rounded-full bg-surface-container-highest/,
  );
});

/** An agent as the Agents page lists it, one that sets every kind of key: what a character card is drawn from. */
const character = {
  ...composing,
  name: 'iris',
  role: 'Product engineer',
  description: 'Turns an idea into an intent.',
  keys: {
    model: 'opus',
    effort: 'high',
    harness: 'claude',
    disallowedTools: 'Bash(git push)',
    permissionMode: 'auto',
    tools: 'Read, Grep',
    output: 'iris.schema.json',
  },
  skills: 'grilling',
  harnessPrompt: 'no-coding',
  mcp: null,
  card: [{ id: 'grilling', name: 'Grilling', description: 'Asks until the plan holds.', tags: ['interview'] }],
  usedBy: [{ from: 'repo', workflow: 'intake', step: 'ask' }],
  fills: [],
};

const agentCard = async (agent: Record<string, unknown>) => {
  const { AgentCard } = await import('../src/components/agent/AgentCard.tsx');
  return routedWith(createElement(AgentCard, { agent: { ...character, ...agent } as never }));
};

test('REFUSED: a character card shows what its agent can do and its model, effort and harness, and none of its other keys', async () => {
  const html = await agentCard({});
  const stats = /<dl data-agent-stats[^>]*>([\s\S]*?)<\/dl>/.exec(html)?.[1] ?? '';
  for (const value of ['opus', 'high', 'claude']) assert.match(stats, new RegExp(`>${value}<`), `the stats hold ${value}: ${stats}`);
  assert.match(
    html,
    /data-agent-skill="grilling"[\s\S]*>Grilling<[\s\S]*line-clamp-2[^>]*>Asks until the plan holds\.</,
    'its skills, in front',
  );
  assert.doesNotMatch(html, /title=/, 'no tooltip: the name link stretched over the card would take its hover');
  assert.match(html, /data-agent-role[^>]*>Product engineer · <span[^>]*>iris<\/span>/);
  for (const hidden of ['Bash(git push)', '>auto<', 'no-coding', 'Read, Grep', 'iris.schema.json', '>interview<', '>grilling<'])
    assert.ok(!html.includes(hidden), `the card leaves ${hidden} to the agent's page`);
});

test("a character card holds one link to its agent's page, and its nodes' links beside it, never inside it", async () => {
  const html = await agentCard({});
  assert.equal([...html.matchAll(/href="\/agents\/user\/iris"/g)].length, 1, html);
  assert.match(html, /<a [^>]*href="\/agents\/user\/iris"[^>]*>Iris<\/a>/, "the person's name is the link");
  assert.match(html, /href="\/workflows\/repo\/intake\/ask"/);
  assert.doesNotMatch(html, /<a [^>]*>(?:(?!<\/a>)[\s\S])*<a /, 'no link inside a link');
});

test("REFUSED: a character card tags each factory its agent fills a step in, linked to its Runs above the card's own link; none for none", async () => {
  const html = await agentCard({ factories: ['nemia', 'pipao'] });
  const tags = [...html.matchAll(/<a [^>]*data-factory-tag="([^"]+)"[^>]*>/g)];
  assert.deepEqual(
    tags.map(([, name]) => name),
    ['nemia', 'pipao'],
    html,
  );
  for (const [tag, name] of tags) assert.match(tag, new RegExp(`href="/factories/${name}"`), "each opens its factory's Runs");
  assert.match(html, /data-factory-tags[^>]*class="[^"]*relative z-10/, "above the name's link stretched over the card");
  assert.doesNotMatch(html, /<a [^>]*>(?:(?!<\/a>)[\s\S])*<a /, 'no link inside a link');
  assert.doesNotMatch(html, /title=/, 'no tooltip: the name link stretched over the card would take its hover');
  for (const none of [await agentCard({ factories: [] }), await agentCard({})]) assert.doesNotMatch(none, /data-factory-tag/);
});

test('REFUSED: a character card draws no stats line for an agent that sets none, nor for one whose file does not read', async () => {
  const unset = await agentCard({ keys: { tools: 'Read' } });
  assert.match(unset, /data-agent-skill="grilling"/, 'the card is drawn');
  assert.doesNotMatch(unset, /data-agent-stats/);
  const broken = await agentCard({ error: 'agents/iris.md: no frontmatter.' });
  assert.match(broken, /agents\/iris\.md: no frontmatter\./);
  assert.doesNotMatch(broken, /data-agent-stats/);
});

test('a run picked to read shows what it would hand, as markdown — badged not succeeded, not judged where it has not succeeded, and unbadged where it has', async () => {
  const { ConcludedPreview } = await import('../src/components/agent/ContextPicker.tsx');
  const preview = (succeeded: boolean) =>
    routedWith(createElement(ConcludedPreview, { run: 'probe-b2' }), [
      [['runs', 'probe-b2', 'concluded'], { run: 'probe-b2', succeeded, section: '\n## From run probe-b2\n\nIt measured **the cache**.' }],
    ]);
  const inFlight = await preview(false);
  assert.match(inFlight, /data-not-succeeded[^>]*>(?:<[^>]*>)*not succeeded, not judged</);
  assert.match(inFlight, /<strong>the cache<\/strong>/);
  assert.doesNotMatch(await preview(true), /data-not-succeeded|not succeeded, not judged/);
});

test('a link to a factory definition keeps its factory and repository in its address, and a link to another origin carries none', async () => {
  const { AgentLink, SkillLink } = await import('../src/components/agent/AgentParts.tsx');
  const place = { factory: 'treed', repo: '/r' };
  const agent = await routedWith(createElement(AgentLink, { from: 'factory', name: 'drafter', place }));
  assert.match(agent, /href="\/factories\/treed\/agents\/drafter\?repo=%2Fr"/, 'the agent link names the factory');
  const skill = await routedWith(createElement(SkillLink, { from: 'factory', name: 'outline', place }));
  assert.match(skill, /href="\/factories\/treed\/skills\/outline\?repo=%2Fr"/, 'the skill link names the factory');
  const yours = await routedWith(createElement(AgentLink, { from: 'user', name: 'drafter', place }));
  assert.match(yours, /href="\/agents\/user\/drafter"/, 'a link of yours is read in default, with no factory');
});

test('a link to a factory definition given no place is read in the factory of the page it is drawn on', async () => {
  const { AgentLink } = await import('../src/components/agent/AgentParts.tsx');
  const { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } = await import('@tanstack/react-router');
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ['/factories/treed/agents'] }),
  });
  await router.load();
  const html = renderToStaticMarkup(
    // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
    createElement(RouterContextProvider, { router, children: createElement(AgentLink, { from: 'factory', name: 'drafter' }) }),
  );
  assert.match(html, /href="\/factories\/treed\/agents\/drafter"/, "the page's factory is carried");
});

test("a link to a repository's agent, or to a node of a repository's workflow, keeps the factory it is read in: the default reads no repository", async () => {
  const { AgentLink, UsedBy } = await import('../src/components/agent/AgentParts.tsx');
  const place = { factory: 'treed', repo: '/r' };
  const agent = await routedWith(createElement(AgentLink, { from: 'repo', name: 'drafter', place }));
  assert.match(agent, /href="\/factories\/treed\/agents\/drafter\?from=repo&amp;repo=%2Fr"/, "a repository's agent link names the factory");
  const { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } = await import('@tanstack/react-router');
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ['/factories/treed/agents/drafter?from=repo'] }),
  });
  await router.load();
  const usedBy = {
    usedBy: [
      { from: 'repo' as const, workflow: 'dev', step: 'implement' },
      { from: 'user' as const, workflow: 'mine', step: 'plan' },
    ],
    fills: [
      { from: 'factory' as const, workflow: 'dev', step: 'implement', hired: false },
      { from: 'factory' as const, workflow: 'build', step: 'review', hired: true },
      { from: 'factory' as const, workflow: 'build', step: 'review', hired: false },
      { from: 'user' as const, workflow: 'mine', step: 'ship', hired: true },
    ],
  };
  const html = renderToStaticMarkup(
    // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
    createElement(RouterContextProvider, { router, children: createElement(UsedBy, { listing: usedBy }) }),
  );
  assert.match(html, /href="\/factories\/treed\/workflows\/repo\/dev\/implement"/, "a repository's node, in the page's factory");
  assert.match(html, /href="\/workflows\/user\/mine\/plan"/, 'a node of yours, with none');
  assert.match(
    html,
    /href="\/factories\/treed\/workflows\/user\/mine\/ship"/,
    'a step of yours the factory hires it into, in that factory',
  );
  assert.equal(
    html.match(/href="\/factories\/treed\/workflows\/factory\/build\/review"/g)?.length,
    1,
    'a step the factory fills, in its factory, once',
  );
  assert.equal(
    html.match(/data-node="dev\/implement"/g)?.length,
    1,
    'a step both named and filled, once, whichever origin each reads it from',
  );
});

test("a route link of the board is the kit's link, underlined only where its caller's classes say so, as the bare link it replaced", async () => {
  const { RouteLink } = await import('../src/components/look/RouteLink.tsx');
  const classOf = async (className?: string) =>
    (await routedWith(createElement(RouteLink, { to: '/agents', className }, 'Agents'))).match(/<a [^>]*class="([^"]*)"/)?.[1].split(' ') ??
    [];
  const bare = await classOf();
  assert.ok(bare.includes('no-underline') && !bare.includes('underline'), `a pill or a row draws no underline: ${bare.join(' ')}`);
  const worded = await classOf('underline');
  assert.ok(worded.includes('underline') && !worded.includes('no-underline'), `a word asks for one: ${worded.join(' ')}`);
  const hovered = await classOf('hover:underline');
  assert.ok(hovered.includes('no-underline') && hovered.includes('hover:underline'), `one under the pointer: ${hovered.join(' ')}`);
});

test("the Built in tag of an agent and of a skill leads to that kind's page in the Library", async () => {
  const { BuiltinTag } = await import('../src/components/look/BuiltinTag.tsx');
  const rows = [
    ['agent', 'argus', '/agents/builtin/argus'],
    ['skill', 'grilling', '/agents/skills/builtin/grilling'],
  ] as const;
  for (const [kind, name, href] of rows) {
    const link = /<a [^>]*>/.exec(await routedWith(createElement(BuiltinTag, { kind, name })))?.[0] ?? '';
    assert.ok(link.includes(`href="${href}"`), `${kind}: ${link}`);
    assert.ok(link.includes(`aria-label="Built in: ${name}, in the Library"`), `${kind}: ${link}`);
  }
});
