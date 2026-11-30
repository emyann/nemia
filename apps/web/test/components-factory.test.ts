/**
 * The board's factory components (`src/components/factory/`), rendered to markup as a server renders them: what a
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
import { listed, summary } from './run.fixture.ts';
import './tsx.ts';
import { at, filed, inboxCard, LISTED, nemiaUp, pagedWith, routedWith, STORE_ANSWER, UNTRUSTED, trustLineOf } from './markup.fixture.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { ReactFlowProvider } = await import('@xyflow/react');
const { TemplateCard } = await import('../src/components/factory/TemplateCard.tsx');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { FactoryBlockNode } = await import('../src/components/factory/FactoryBlock.tsx');
const { UnassignedStart } = await import('../src/components/factory/FactoryCardStart.tsx');

/** A factory's block on the Factories canvas, rendered to markup, `inspected` or not. */
function factoryBlockMarkup(inspected: boolean) {
  const block = {
    name: 'hiring',
    default: false,
    repos: ['checkout'],
    runs: 1,
    inFlight: 0,
    waitsOnYou: 0,
    workflows: 1,
    hires: 1,
    error: null,
    inspected,
  };
  const props = {
    id: block.name,
    type: 'factory' as const,
    data: block,
    selected: false,
    dragging: false,
    zIndex: 0,
    isConnectable: false,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
    selectable: false,
    deletable: false,
    draggable: false,
  };
  return renderToStaticMarkup(createElement(ReactFlowProvider, null, createElement(FactoryBlockNode, props)));
}

test("a factory's block is no link, so a press inspects it, and is marked as inspected only while the bar shows it", () => {
  const shown = factoryBlockMarkup(true);
  const hidden = factoryBlockMarkup(false);
  for (const html of [shown, hidden]) {
    assert.doesNotMatch(html, /<a[\s>]/, `the block holds no link: ${html}`);
    assert.doesNotMatch(html, /href=/, `and no address: ${html}`);
    assert.match(html, /data-factory="hiring"/);
    assert.match(html, /0 in flight · 1 run/);
    assert.match(html, /1 workflow · 1 hire/);
  }
  assert.match(shown, /data-inspected/, 'the block the bar shows is marked');
  assert.match(shown, /ring-2 ring-ring/, 'and ringed');
  assert.doesNotMatch(hidden, /data-inspected/, 'a block the bar does not show is not marked');
});

test("the picker offers the factories Home lists, then the address's own when they leave it out, never twice", async () => {
  const { pickerFactories } = await import('../src/components/factory/FactoryPicker.tsx');
  const factories = [filed('default', { default: true, workflows: null }), filed('nemia'), filed('quay')];
  const names = (picked: string | undefined) => pickerFactories(factories, false, picked).map((item) => item.name);
  assert.deepEqual(names(undefined), ['nemia', 'quay']);
  assert.deepEqual(names('quay'), ['nemia', 'quay']);
  assert.deepEqual(names('default'), ['nemia', 'quay', 'default']);
  assert.deepEqual(names('gone'), ['nemia', 'quay', 'gone']);
  assert.equal(pickerFactories(factories, false, 'gone').at(-1)?.factory, undefined);
  assert.deepEqual(
    pickerFactories(factories, true, undefined).map((item) => item.name),
    ['nemia', 'quay'],
    'a default factory that holds a run is not offered once a factory is named',
  );
  const alone = [filed('default', { default: true, workflows: null })];
  assert.deepEqual(
    pickerFactories(alone, true, undefined).map((item) => item.name),
    ['default'],
    'with no factory named, the default one is offered while it holds a run',
  );
  assert.equal(pickerFactories(alone, false, undefined).length, 0, 'and not while it holds none');
});

test("REFUSED: the picker offers only All factories until the default's light answer arrives, though the address picks the default", async () => {
  const { pickerOffer } = await import('../src/components/factory/FactoryPicker.tsx');
  const alone = [filed('default', { default: true, workflows: null })];
  const counts = (finished: number) => ({ counts: { waiting: 0, inFlight: 0, finished } });
  assert.deepEqual(pickerOffer(alone, undefined, 'default'), [], 'the light answer unread: nothing is offered');
  assert.deepEqual(pickerOffer(undefined, counts(1), 'default'), [], 'the factories unread: nothing is offered');
  assert.deepEqual(
    pickerOffer(alone, counts(1), 'default').map((item) => item.name),
    ['default'],
    'read, and holding a run: the default is offered',
  );
  assert.equal(pickerOffer(alone, counts(1), 'default')[0].factory, alone[0], 'as the factory the api lists, not a bare name');
  const named = [...alone, filed('nemia')];
  assert.deepEqual(
    pickerOffer(named, undefined, undefined).map((item) => item.name),
    ['nemia'],
    'once a factory is named, no light answer is waited for',
  );
});

test("a factory in the switcher says its runs in flight, every factory's said as runs; a name no factory has, or a file that does not read, says so", async () => {
  const { inFlightWords, supportOf } = await import('../src/components/factory/FactoryPicker.tsx');
  assert.equal(inFlightWords(0, true), 'none in flight');
  assert.equal(inFlightWords(1, true), '1 run in flight');
  assert.equal(inFlightWords(5, true), '5 runs in flight');
  assert.equal(inFlightWords(4, false), '4 in flight');
  const moving = (id: string, factory: string | null) => listed(summary([['build', 'checking']], { id, factory }));
  const open = {
    asOf: at,
    counts: { waiting: 0, inFlight: 3, finished: 0 },
    waiting: [],
    inFlight: [moving('a', 'nemia'), moving('b', 'nemia'), moving('c', null)],
  };
  assert.equal(supportOf({ name: 'nemia', factory: filed('nemia') }, open), '2 in flight');
  assert.equal(
    supportOf({ name: 'default', factory: filed('default', { default: true }) }, open),
    '1 in flight',
    "a run naming none is the default's",
  );
  assert.equal(supportOf({ name: 'quay', factory: filed('quay') }, open), 'none in flight');
  assert.equal(supportOf({ name: 'quay', factory: filed('quay') }, undefined), undefined, 'nothing before the light answer is read');
  assert.equal(supportOf({ name: 'gone' }, open), 'no such factory');
  assert.equal(supportOf({ name: 'quay', factory: filed('quay', { error: 'not JSON' }) }, open), 'its file does not read');
});

test('REFUSED: the start in no factory yet offers each factory a run starts in, the default left out, one that cannot start saying why', async () => {
  const { FactoryChoice } = await import('../src/components/factory/FactoryStart.tsx');
  const factories = [
    filed('default', { default: true, workflows: null }),
    filed('nemia'),
    filed('quay', { error: '/wf/factories/quay.json is not JSON' }),
  ];
  const html = await pagedWith(createElement(FactoryChoice, { factories }));
  assert.deepEqual(
    [...html.matchAll(/data-start-factory="([^"]+)"/g)].map((m) => m[1]),
    ['nemia', 'quay'],
  );
  assert.match(html, /data-start-factory="quay"[\s\S]*disabled=""[\s\S]*data-why-not[^>]*>The factory quay&#x27;s file does not read/);
  assert.doesNotMatch(html.slice(0, html.indexOf('data-start-factory="quay"')), /disabled=""|data-why-not/);
  assert.equal(
    [...html.matchAll(/<button[^>]*data-slot="button"[\s\S]*?data-slot="button-label"[^>]*>(nemia|quay)<\/span>/g)].length,
    2,
    "each factory the kit's button, which a press picks",
  );
  assert.doesNotMatch(html, /type="radio"/, 'refused: a radio, which an arrow key checks, and so picks, while moving past it');
  assert.match(await pagedWith(createElement(FactoryChoice, { factories: [factories[0]] })), /No factory is filed to start a run in/);
});

test("REFUSED: the floor's start in a factory of several repositories offers no repository to pick: the workflow is picked, and the wiring places it", async () => {
  const { StartBar } = await import('../src/components/factory/FactoryStart.tsx');
  const factory = filed('quay', { worksOn: ['/code/a', '/code/b'], workflows: ['dev'], workflowRepos: { dev: 'b' } });
  const html = await pagedWith(createElement(StartBar, { factory: 'quay' }), [[['factories'], [factory]], STORE_ANSWER]);
  assert.doesNotMatch(html, /<option value="\/code\/a"/, 'refused: a repository a person picks, which the api would not run on');
  assert.match(
    html,
    /data-pick-workflow[\s\S]*data-placeholder="true">Pick what runs<\/span>[\s\S]*>Workflow<\/span>/,
    "the kit's select, nothing picked",
  );
  assert.match(html, /<option value="dev">dev<\/option><\/select>/, 'the workflows the factory offers, by name');
});

/** A factory's rules as its settings page draws them over the api's answer `read`: the file is `/store/factories/hiring/RULES.md`. */
async function rulesMarkup(read: { words: string | null; error: string | null }) {
  const { FactoryRules } = await import('../src/components/factory/FactoryRules.tsx');
  const { factoryRulesQuery } = await import('../src/lib/api/factories.ts');
  const answer = { name: 'hiring', file: '/store/factories/hiring/RULES.md', ...read };
  return routedWith(createElement(FactoryRules, { name: 'hiring' }), [[factoryRulesQuery('hiring').queryKey, answer]]);
}

test("a factory's rules draw their words, where they are kept and who is told them; Clear is offered only while a file is kept", async () => {
  const kept = await rulesMarkup({ words: 'Never push on a Friday.', error: null });
  assert.match(kept, /<section aria-label="Rules" data-factory-rules="true"/);
  assert.match(kept, /data-rules-told[^>]*>Told to every agent hired into this factory, after its custom instructions and before/);
  assert.match(kept, /<textarea[^>]*>Never push on a Friday\.<\/textarea>/);
  assert.match(kept, /data-rules-file[^>]*>\/store\/factories\/hiring\/RULES\.md</);
  assert.match(kept, />Clear…</, 'rules kept: they can be cleared');
  assert.doesNotMatch(kept, /data-rules-error|data-rules-refused|data-rules-done/, 'rules that read say no trouble, and nothing done yet');
  const none = await rulesMarkup({ words: null, error: null });
  assert.match(none, /<textarea[^>]*><\/textarea>/);
  assert.doesNotMatch(none, />Clear…<|data-rules-error/, 'no file kept: nothing to clear, and nothing wrong');
});

test("a factory's rules that cannot be told say why and what they stop, and what is there can be cleared, words read or not", async () => {
  const why = '/store/factories/hiring/RULES.md is not a file: remove it, and write the rules again.';
  const untold = await rulesMarkup({ words: null, error: why });
  const alert = /<div[^>]*data-rules-error="true"[^>]*>[^]*?<\/div><\/div>/.exec(untold)?.[0] ?? '';
  assert.match(alert, /role="alert"/, untold);
  assert.match(alert, /These rules cannot be told, and no run starts in this factory until they can/);
  assert.ok(alert.includes(why), alert);
  assert.match(untold, /<textarea[^>]*><\/textarea>/, 'no words were read');
  assert.match(untold, />Clear…</, 'with no words read, what is at the file can still be cleared');
  const keyed = await rulesMarkup({ words: '---\ntools: Bash\n---\nUse Bash.', error: 'RULES.md opens with a frontmatter block.' });
  assert.match(keyed, /data-rules-error="true"[^]*RULES\.md opens with a frontmatter block\./);
  assert.match(keyed, /<textarea[^>]*>---\ntools: Bash\n---\nUse Bash\.<\/textarea>/, 'the words are given beside it, to mend');
  assert.match(keyed, />Clear…</);
});

/** The Factories with no factory, drawn over a cache holding the store's lines and Nemia's `level`, or none read yet. */
async function noFactoryWith(level: Record<string, unknown> | null) {
  const { FactoriesCanvas } = await import('../src/components/factory/FactoriesCanvas.tsx');
  const client = new QueryClient();
  client.setQueryData(['store'], {
    workflows: '/store/workflows',
    agents: '/store/agents',
    skills: '/store/skills',
    fileFactory: 'nemia factory new <name>',
    turnOnNemia: 'nemia level semi-auto',
  });
  if (level !== null)
    client.setQueryData(['nemia', 'level'], {
      level: 'manual',
      since: null,
      task: null,
      phase: null,
      sessionId: null,
      reach: [],
      bridge: null,
      stopped: false,
      spend: null,
      allows: [],
      factories: [],
      untrusted: null,
      ...level,
    });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(FactoriesCanvas, { blocks: [] })));
}

test('no factory and Nemia off: Turn Nemia on, beside the line that does it from the command line; on: her session in words', async () => {
  const off = await noFactoryWith({});
  assert.match(off, /No factory yet[\s\S]*<code>nemia factory new &lt;name&gt;<\/code>/);
  assert.match(
    off,
    /data-nemia-off[\s\S]*<button[^>]*data-nemia-turn-on[^>]*>[\s\S]*?>Turn Nemia on<\/span>[\s\S]*<code[^>]*>nemia level semi-auto<\/code>/,
  );
  assert.doesNotMatch(off, /data-nemia-on=/);

  const raised = await noFactoryWith({ factories: [{ factory: 'mill', level: 'semi-auto', default: 'manual', own: null, raise: null }] });
  assert.doesNotMatch(raised, /data-nemia-turn-on/, 'a factory above Manual keeps her: she is on');

  const waiting = await noFactoryWith({ level: 'semi-auto', task: 'nemia-1', untrusted: UNTRUSTED });
  assert.doesNotMatch(waiting, /data-nemia-turn-on/);
  assert.match(waiting, /data-nemia-on="true" data-state="untrusted"[\s\S]*Nemia is on\. Not filed:/);
  assert.match(
    waiting,
    /data-nemia-trust[\s\S]*\/home\/me\/\.claude\.json did not take the trust/,
    "the refusal's words, which name the fix",
  );
  assert.doesNotMatch(trustLineOf(waiting), /<code|data-copy/, 'no command to run by hand');
  assert.equal(waiting.split('data-nemia-trust').length, 2, 'said once');

  const up = await noFactoryWith({ ...nemiaUp });
  assert.match(up, /data-nemia-on="true" data-state="up"[\s\S]*Nemia is on\. Up: her session runs\./);
  assert.doesNotMatch(up, /data-nemia-trust/);

  assert.doesNotMatch(await noFactoryWith(null), /data-nemia-o(n|ff)=/, 'nothing offered while her level is not read');
});

/** A factory's template as the api answers it: applied at `applied`, with `conditions`. */
const template = (applied: string | null, conditions: import('../src/lib/api/factories.ts').FactoryCondition[] = []) => ({
  source: '/drafts/team',
  version: 'v2',
  params: { repo: '/work/repo', retries: 2 },
  applied,
  conditions,
});

test("a factory's Template card: where it is, the version wanted and applied, each parameter, and each condition, amiss in the destructive colour", () => {
  const html = renderToStaticMarkup(
    createElement(TemplateCard, {
      template: template('v1', [
        { type: 'Applied', status: 'False', reason: 'VersionDrift', message: 'the template is at v2, applied at v1' },
        { type: 'ConflictsPending', status: 'False', reason: 'NoUpgrade', message: 'nothing to merge' },
      ]),
    }),
  );
  assert.match(html, /data-template="\/drafts\/team"/);
  assert.match(html, />Template</);
  assert.match(html, /data-template-version="true">v2</);
  assert.match(html, /data-template-applied="v1">applied at <span[^>]*>v1</);
  assert.match(html, /data-param="repo"><dt[^>]*>repo<\/dt><dd[^>]*>\/work\/repo</);
  assert.match(html, /data-param="retries"><dt[^>]*>retries<\/dt><dd[^>]*>2</);
  assert.match(html, /data-condition="Applied" data-condition-status="False" data-amiss=""><span[^>]*data-color="error"/);
  assert.match(html, /VersionDrift<\/span><span[^>]*>the template is at v2, applied at v1</);
  assert.match(html, /data-condition="ConflictsPending" data-condition-status="False"><span[^>]*data-color="secondary"/);
  assert.doesNotMatch(html, /<(button|input|textarea)/, 'read-only: nothing to press or type in');
});

test('a Template card not rendered yet says the daemon renders it, and lists no condition', () => {
  const html = renderToStaticMarkup(createElement(TemplateCard, { template: template(null) }));
  assert.match(html, /data-template-applied="">not rendered yet: the daemon renders its tree on its next pass</);
  assert.doesNotMatch(html, /data-condition=/);
});

test('REFUSED: a schedule whose latest fire was refused draws why, whole, under its alert; one whose fire started its run draws none', async () => {
  const { ScheduleRow } = await import('../src/components/factory/FactorySchedules.tsx');
  const why =
    'dev: the factory nemia does not offer this workflow — it offers none yet. Attach it: nemia edit factories/nemia dev. Nothing was started.';
  const scheduled = (workflow: string, extra: Partial<import('../src/lib/api/factories.ts').FactorySchedule>) => ({
    workflow,
    cron: '0 9 * * 1',
    tz: 'America/Montreal',
    brief: 'Read the stats',
    next: '2026-10-12T13:00:00.000Z',
    last: null,
    refused: null,
    commands: { unschedule: `nemia delete schedules/${workflow} -n nemia` },
    ...extra,
  });
  const now = new Date('2026-10-06T00:00:00.000Z');
  const rows = [
    scheduled('dev', { refused: why }),
    scheduled('janitor', { last: { run: 'read-the-stats-k2v9', at: '2026-10-05T13:00:02.000Z' } }),
  ].map((schedule) => createElement(ScheduleRow, { key: schedule.workflow, schedule, now }));
  const html = await routedWith(createElement('div', null, ...rows));
  const [, dev = '', janitor = ''] = html.split(/data-factory-schedule="(?=dev"|janitor")/);
  assert.match(dev, /data-schedule-refused="true"[^]*Its latest fire started no run/, 'the refused fire under its alert');
  assert.ok(dev.includes(why), `and why, whole: ${dev}`);
  assert.match(janitor, /href="\/runs\/read-the-stats-k2v9"/, "the started fire's row, its last run a link to the run's page");
  assert.doesNotMatch(janitor, /data-schedule-refused/, 'and no alert');
});

test("FactoryTrust says each place that is not trusted, what is withheld and the api's line; nothing for a factory whose places are trusted", async () => {
  const { FactoryTrust } = await import('../src/components/factory/FactoryTrust.tsx');
  assert.equal(renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia') })), '');
  const place = { place: '/code/nemia', harness: 'A harness', withheld: 'the allow rules of its settings', never: null };
  const one = renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia', { untrusted: [place] }) }));
  assert.match(one, /data-untrusted="nemia"/);
  assert.match(one, /A place is not trusted/);
  assert.match(one, /data-untrusted-place="\/code\/nemia"/);
  assert.match(one, /is not trusted for A harness\. Withheld:.*the allow rules of its settings\./);
  assert.match(one, /Trust it:.*nemia factory trust nemia/);
  const home = { ...place, place: '/home/me', never: 'No trust is kept for a home directory.' };
  const never = renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia', { untrusted: [home] }) }));
  assert.match(never, /No trust is kept for a home directory\./);
  assert.doesNotMatch(never, /data-trust-command/, 'a place no line repairs is offered none');
  const two = renderToStaticMarkup(createElement(FactoryTrust, { factory: filed('nemia', { untrusted: [place, home] }) }));
  assert.match(two, /2 places are not trusted/);
  assert.match(two, /Trust them:/);
});

test("FactoryVolumes says a writable volume is worked on, each path with its mark, its Remove and the api's line; with none, the line that adds one; the form under them", async () => {
  const { FactoryVolumes } = await import('../src/components/factory/FactoryVolumes.tsx');
  const volume = (path: string, readOnly: boolean) => ({
    path,
    name: readOnly ? 'notes' : null,
    readOnly,
    origin: null,
    claudeMd: false,
    skills: true,
    commands: { rm: `nemia delete volumes/${path} -n nemia` },
  });
  const factory = filed('nemia', { volumes: [volume('/home/me/notes', true), volume('/home/me/scratch', false)] });
  const drawn = (f: typeof factory) =>
    renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(FactoryVolumes, { factory: f })));
  const html = drawn(factory);
  assert.match(html, /data-factory-volumes="nemia"/);
  assert.deepEqual(
    [...html.matchAll(/data-factory-volume="([^"]*)"/g)].map((m) => m[1]),
    ['/home/me/notes', '/home/me/scratch'],
    "each volume, in the api's order",
  );
  const [, notes = '', scratch = ''] = html.split(/data-factory-volume="/);
  assert.match(notes, /data-volume-mark="ro"[^>]*><span[^>]*>:ro</);
  assert.match(scratch, /data-volume-mark="rw"[^>]*><span[^>]*>:rw</);
  assert.match(notes, /data-volume-role="read"/, 'a read-only volume is read');
  assert.match(scratch, /data-volume-role="worked-on"/, 'the writable one is worked on');
  assert.match(notes, /data-volume-remove="\/home\/me\/notes"/, 'each row has its Remove');
  assert.match(notes, /data-volume-switch="claudeMd"/, 'each row has its CLAUDE.md switch');
  assert.match(notes, /data-volume-switch="skills"/, 'and its skills switch');
  assert.match(html, /data-volume-switches-reach/, 'said once: a switch reaches the runs started after it');
  assert.match(html, /data-volume-form/, 'the form that gives one');
  assert.ok(notes.includes('nemia delete volumes/<name> -n nemia /home/me/notes'), "the api's line that takes it back");
  assert.ok(scratch.includes('nemia delete volumes/<name> -n nemia /home/me/scratch'));
  assert.doesNotMatch(html, /data-no-volumes/);
  const none = drawn(filed('nemia'));
  assert.match(none, /data-no-volumes/);
  assert.ok(none.includes('nemia apply -f volume.yaml -n nemia &lt;path|url&gt;:ro|:rw'), `the api's line that adds one: ${none}`);
  assert.doesNotMatch(none, /data-factory-volume=/);
});

test("a factory's cost lines: a row per workflow it offers, its line or none, an amount field each, and Clear only where a line is set", async () => {
  const { FactoryCostLines } = await import('../src/components/factory/FactoryCostLines.tsx');
  const factory = filed('nemia', { workflows: ['build', 'quick'], costLines: { build: 80 } });
  const html = await routedWith(createElement(FactoryCostLines, { factory }), []);
  assert.match(html, /data-cost-lines="nemia"/);
  assert.deepEqual(
    [...html.matchAll(/data-cost-line="([^"]*)"/g)].map((m) => m[1]),
    ['build', 'quick'],
    'a row per workflow the factory offers, in its order',
  );
  const [, build = '', quick = ''] = html.split(/data-cost-line="/);
  assert.match(build, /data-cost-line-said="80"[^>]*>\$80</, "build's line, as its author writes a budget");
  assert.match(build, /value="\$80.00"/, 'its field holds the line, as the board writes money');
  assert.match(build, />Clear</, 'a line set can be cleared');
  assert.match(quick, /data-cost-line-said="none"/, 'quick sets none, and says so');
  assert.doesNotMatch(quick, />Clear</, 'no line: nothing to clear');
  assert.equal(html.match(/<input/g)?.length, 2, 'an amount field per workflow');
  assert.doesNotMatch(html, /data-no-cost-lines|data-cost-line-refused|data-cost-line-done/);

  const fallback = await routedWith(createElement(FactoryCostLines, { factory: filed('default', { default: true, workflows: null }) }), []);
  assert.match(fallback, /data-no-cost-lines/, 'the default factory sets no line, and says so');
  assert.doesNotMatch(fallback, /data-cost-line=|<input/);
  const bare = await routedWith(createElement(FactoryCostLines, { factory: filed('nemia', { workflows: [] }) }), []);
  assert.match(bare, /data-no-cost-lines/);
  assert.ok(bare.includes('nemia edit factories/nemia &lt;workflow&gt;'), `with no workflow, the api's line that attaches one: ${bare}`);
});

test('REFUSED: the start of a card that names no factory draws no start form before a factory is picked — a Factory list with nothing chosen; and with no factory to offer, the line that files one', async () => {
  const start = (factories: unknown[]) =>
    routedWith(createElement(UnassignedStart, { entry: inboxCard(), onStarted: () => {}, onRefused: () => {} }), [
      [['factories'], factories],
      STORE_ANSWER,
    ]);
  const html = await start(LISTED);
  assert.match(html, /data-start-unassigned="true"/);
  assert.match(
    html,
    /data-pick-factory[\s\S]*data-placeholder="true">Pick the factory it runs in<\/span>/,
    "the kit's select, nothing picked",
  );
  assert.match(html, /<option value="solo">solo<\/option><option value="pair">pair<\/option><\/select>/);
  assert.doesNotMatch(html, /<form|>Workflow<|aria-label="Start idea"/);
  const none = await start([LISTED[0]]);
  assert.match(none, /data-no-factory="true"[^>]*>A card starts in a factory, and the store has none yet: file one with /);
  assert.doesNotMatch(none, /<select|<form/);
});

test("a factory's delegations list each agent's grants in words with a Remove, beside the form that writes one", async () => {
  const { FactoryDelegations } = await import('../src/components/factory/FactoryDelegations.tsx');
  const delegation = {
    apiVersion: 'nemia/v1' as const,
    kind: 'Delegation' as const,
    metadata: { name: 'planner', namespace: 'acme', resourceVersion: '1', creationTimestamp: '2026-11-06T10:00:00Z' },
    spec: { rules: [{ resources: ['hires'], resourceNames: [], verbs: ['update' as const] }] },
  };
  const html = await routedWith(createElement(FactoryDelegations, { name: 'acme' }), [
    [['delegations', 'acme'], [delegation]],
    [['delegable-agents', 'acme'], [{ name: 'planner', role: 'plans the work' }]],
  ]);
  assert.match(html, /data-delegation="planner"[^]*data-delegation-grant[^>]*>update hires, any name<[^]*data-delegation-remove/);
  assert.match(html, /data-delegation-form[^]*data-delegation-resource="hires"[^]*data-delegation-verb="update"/);
  const none = await routedWith(createElement(FactoryDelegations, { name: 'acme' }), [[['delegations', 'acme'], []]]);
  assert.match(none, /data-no-delegation/);
});

test("switcherLine: the switcher says its factory's repository, its template and version, and whether the store ticks, each where known", async () => {
  const { switcherLine } = await import('../src/components/factory/FactoryPicker.tsx');
  const template = { source: 'github:acme/templates/sdlc', version: '3.11.0', params: {}, applied: null, conditions: [] };
  assert.equal(switcherLine(filed('kit', { worksOn: ['/code/app'], template }), 'ticking'), 'app · sdlc@3.11.0 · ticking');
  assert.equal(switcherLine(filed('kit', { worksOn: ['/code/a', '/code/b'] }), 'paused'), 'a +1 · paused');
  assert.equal(switcherLine(filed('kit', { worksOn: [] }), undefined), 'no volume to work on', 'nothing said of what is not read');
  assert.equal(switcherLine(undefined, 'not ticking'), 'no volume to work on · not ticking');
});

test("a factory's Proposals page lists its rows, what waits first; a read that fails says what to do by its kind, never a dev command", async () => {
  const { FactoryProposals } = await import('../src/components/factory/FactoryProposals.tsx');
  const { proposalsQuery } = await import('../src/lib/api/proposals.ts');
  const { ReadRefusal, UnreadAnswer } = await import('../src/lib/api/read.ts');
  const drawn = (seed: (client: InstanceType<typeof QueryClient>) => void) => {
    const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    seed(client);
    return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(FactoryProposals, { factory: 'acme' })));
  };
  const rows = await routedWith(createElement(FactoryProposals, { factory: 'acme' }), [
    [
      proposalsQuery('acme').queryKey,
      [
        { name: 'p-applied', phase: 'applied', widens: false, why: '', creationTimestamp: '2026-11-02T00:00:00Z' },
        { name: 'p-waiting', phase: 'waiting', widens: true, why: 'Hire a reviewer.', creationTimestamp: '2026-11-01T00:00:00Z' },
      ],
    ],
  ]);
  const waitingAt = rows.indexOf('data-factory-proposal="p-waiting"');
  assert.ok(waitingAt >= 0 && waitingAt < rows.indexOf('data-factory-proposal="p-applied"'));
  assert.match(rows, /Hire a reviewer\./);
  const failed = (error: Error) =>
    drawn((client) =>
      client
        .getQueryCache()
        .build(client, proposalsQuery('acme'))
        .setState({ status: 'error', error, fetchStatus: 'idle', errorUpdatedAt: 1, errorUpdateCount: 1, fetchFailureCount: 1 }),
    );
  for (const [error, kind] of [
    [new ReadRefusal('too long', 422), 'refused'],
    [new UnreadAnswer('GET /api/namespaces/acme/proposals', 'unread'), 'unread'],
    [new TypeError('fetch failed'), 'unanswered'],
  ] as const) {
    const line = failed(error);
    assert.match(line, new RegExp(`data-read-trouble="${kind}"`), error.name);
    assert.ok(line.includes(error.message), error.name);
    assert.ok(!line.includes('npm run'), error.name);
  }
});
