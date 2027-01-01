/**
 * What a factory's settings page reads, typed by the board's views of `objects`: its programs, its rules and its instruction as the api
 * reads them, the factory in each of its states (`settingsFactory`) and the cache a page story is drawn over (`settingsSeeded`).
 */
import { http, HttpResponse } from 'msw';
import type { Factory as FactoryObject, FactoryRetention, FactoryRetentionSet, FactoryStorage, Program, Retention, RetentionClock } from 'objects';
import { factoriesQuery, factoryInstructionQuery, factoryRulesQuery, factoryTriggersQuery, retentionAsked, type Factory } from '../../src/lib/api/factories';
import { factoryProgramsQuery, restartAsked } from '../../src/lib/api/programs';
import { mayKey, mayQuery } from '../../src/lib/api/roles';
import { nemiaQuery } from '../../src/lib/api/nemia';
import { secretsQuery } from '../../src/lib/api/secrets';
import { nemiaStatus } from './agents';
import { homeLine, rendered, volumes } from './factories';
import { factoryView, FACTORY, seeded } from './proposals';

/** A program of the factory, writing `writes`, its status as given, with what else its file says where given. */
const program = (name: string, writes: string[], status: Program['status'], more: Partial<Program['spec']> = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Program',
    metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { run: 'node $WF_CARRIED_FILES/writer.ts', writes, duties: [], ...more },
    status,
  }) satisfies Program;

/** Its programs: one running, one waiting, and, where `down`, one down with why. */
export const programs = (down: boolean) => [
  program('github', ['ci'], { phase: 'Running', restarts: 0, since: '2026-12-10T08:00:00.000Z' }),
  program('land', ['merged', 'turn'], { phase: 'Waiting', restarts: 0, since: '2026-12-10T08:00:00.000Z', message: 'waiting for a slot' }),
  ...(down ? [program('base-ci', ['base-ci'], { phase: 'Down', restarts: 3, since: '2026-12-10T09:00:00.000Z', message: 'base-ci exited 1: gh is not logged in' })] : []),
];

/** Two programs that listen: one that writes a condition too, running, and one that writes none and has not run yet. */
export const listening = [
  program('counter', ['counted'], { phase: 'Running', restarts: 0, since: '2026-12-10T08:00:00.000Z' }, {
    listens: [
      { event: 'StepSignedOff', workflow: 'publish', step: 'proofread', labels: { shelf: 'novels' } },
      { event: 'RunFailed' },
    ],
  }),
  program('teller', [], { phase: 'Pending', restarts: 0 }, { listens: [{ event: 'RunStarted' }, { event: 'RunFailed' }] }),
];

/** The variable `as` given the key `key` of the Secret `name`. */
const from = (as: string, name: string, key: string) => ({ [as]: { valueFrom: { secretKeyRef: { name, key } } } });

/** Three programs: one that waits for a value, one down that is given two Secrets, and one that factories share. */
export const given = [
  program(
    'issue-tracker',
    [],
    {
      phase: 'Waiting',
      restarts: 0,
      message:
        'it waits for a value of the key token of the Secret tracker, given as TRACKER_TOKEN: nemia factory secret set mill tracker token',
    },
    { env: from('TRACKER_TOKEN', 'tracker', 'token') },
  ),
  program(
    'vault-copy',
    ['copied'],
    {
      phase: 'Down',
      restarts: 3,
      since: '2026-12-10T09:00:00.000Z',
      message: 'it ended 3 times in a row: read nemia programs log mill vault-copy, then nemia programs restart mill vault-copy',
    },
    { env: { ...from('VAULT_TOKEN', 'vault', 'token'), ...from('VAULT_ADDRESS_OF_THE_TEAM', 'vault', 'address-of-the-team') } },
  ),
  program('lander', ['merged'], { phase: 'Running', restarts: 0, since: '2026-12-10T08:00:00.000Z' }, { shared: true }),
];

/**
 * What the roles answer of a restart of each of `asked`, as the cache holds it: yes for each, but those `no` names.
 * @param asked The programs drawn.
 * @param no The names of the programs the person may not restart.
 */
export const mayRestart = (asked: readonly Program[], no: readonly string[] = []) => {
  const calls = asked.map(restartAsked);
  const answered = calls.map((one) => [mayKey(one), { may: no.includes(one.name) ? 'no' : 'yes', roles: [] }]);
  return [mayQuery(calls).queryKey, Object.fromEntries(answered)] as const;
};

/** Its rules file, as it reads. */
export const RULES_WORDS = [
  '# Rules',
  '',
  'Told to every agent hired here.',
  '',
  '- **Ask first.** Nothing lands on main without a person reading it.',
  '- **Small commits.** One idea each, with a plain message.',
  '- **Leave nothing dead.** A change removes what it replaces.',
  '',
  '## Routing',
  '',
  '- **intake**: an idea still loose.',
  '- **quick**: a change the card settles.',
  '',
].join('\n');

/**
 * A rules file of sections, as a factory's grows: rules at the top with long leads, a section with a lead paragraph, a section that is
 * only a paragraph, and one whose plain bullets stand around a rule. Twelve entries: nine rules, and three sections' own text.
 */
export const SECTIONED_RULES = [
  '- **Ask first.** Nothing lands on main without a person reading it.',
  '- **When a call your work needs is refused, do not route around it in silence**: sign off with it at the top, as an open question.',
  '- **A card routed wrong is said, not worked around.** Sign off blocked, saying which workflow it needs.',
  '- **Leave nothing dead behind.** A change removes what it replaces.',
  '',
  '## Routing',
  '',
  "The front door's judge routes a card by what it asks, never by its size:",
  '',
  '- **intake**: an idea still loose.',
  '- **quick**: a change the card settles.',
  '',
  '## The code',
  '',
  '- **The runtime owns how a session runs; the layers above own what it means.** The judgement stays a screen long.',
  '- **Errors say what to do next.** A message names the fix.',
  '',
  '## Effect',
  '',
  'Before you read, write or judge a file that imports from `effect`, read the docs installed with the version the workspace pins.',
  '',
  '## Git',
  '',
  '- Commit on your branch, in small commits with plain messages.',
  '- **A workflow step never pushes, never merges into the base branch, never force-deletes a branch.** The run does it in its place.',
  '- If you are a workflow step, commit as you go.',
  '',
].join('\n');

/** What the instruction reads, kept in the store. */
export const NEMIA_WORDS = ['# Nemia builds Nemia', '', 'Ask before a change to the store.', '', '**Land.** Nothing on a Friday.', '**Review.** Read every line.', ''].join('\n');

/** The rules as the api answers them. */
export const rulesAnswer = (words: string | null, error: string | null = null) => ({
  name: FACTORY,
  file: `/store/factories/${FACTORY}/RULES.md`,
  words,
  error,
});

/** The instruction as the api answers it, kept in the store. */
export const instructionAnswer = (words: string | null) => ({
  name: FACTORY,
  path: null,
  store: true,
  file: `/store/factories/${FACTORY}/NEMIA.md`,
  words,
  error: null,
  stored: words !== null,
});

/** A folder cloned from GitHub, which its runs work in. */
const cloned = { path: '/work/nemia', name: 'nemia', readOnly: false, origin: 'git@github.com:acme/nemia.git', claudeMd: true, skills: true };

/** The factory a person made, from a template, with its folders and the line that opens its home. */
export const settingsFactory = (over: Partial<Factory> = {}) =>
  ({
    ...factoryView(FACTORY),
    commands: { ...factoryView(FACTORY).commands, home: homeLine },
    template: rendered,
    volumes: [cloned, ...volumes],
    ...over,
  }) satisfies Factory;

/** What the runs of the factory hold on the disk, two of their folders with no size yet, and the largest of them. */
export const STORAGE: FactoryStorage = {
  products: { count: 412, size: 734_003_200 },
  byproducts: { count: 96, size: 21_474_836_480, unmeasured: 2 },
  uploads: { count: 3, size: 48_128, unmeasured: 0 },
  largest: [
    { run: 'a-page-that-says-what-each-order-weighs-k2p4', size: 6_442_450_944 },
    { run: 'one-shorter-m3q8', size: 3_221_225_472 },
    { run: 'the-totals-of-a-basket-read-once-z7t1', size: 1_073_741_824 },
  ],
  retention: { succeeded: { days: 3, by: 'server' }, failed: { days: 10, by: 'factory' }, transcripts: { days: null, by: 'factory' } },
};

/** The api as the page asks it for what a factory's runs hold on the disk. */
export const storageAnswer = http.get('/api/factories/:name', ({ request, params }) => {
  if (new URL(request.url).searchParams.get('include') !== 'storage') return undefined;
  return HttpResponse.json({
    apiVersion: 'nemia/v1',
    kind: 'Factory',
    metadata: { name: String(params.name), creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' },
    spec: { hires: {}, volumes: [] },
    status: { conditions: [], untrusted: [], storage: STORAGE },
  } satisfies FactoryObject);
});

/** The server's own days, which a clock put back to `server` follows. */
const SERVER_DAYS: Record<RetentionClock, number> = { succeeded: 3, failed: 7, transcripts: 30 };

/**
 * The api as the form that sets a factory's days asks it, a dry run and a write alike: what would hold, and what is past it.
 * @param held How long the factory keeps each thing now.
 * @param past What is past the days that would hold; one that never settles holds the answer open.
 * @param heard Where each set asked for is noted, in order.
 */
export const retentionAnswer = (
  held: Retention,
  past: (retention: Retention) => FactoryRetention['past'] | Promise<FactoryRetention['past']>,
  heard: FactoryRetentionSet[] = [],
) =>
  http.put<{ name: string }, FactoryRetentionSet>('/api/factories/:name/retention', async ({ request, params }) => {
    const set = await request.json();
    heard.push(set);
    const of = (clock: RetentionClock) => {
      const asked = set[clock];
      if (asked === undefined) return held[clock];
      if (asked === 'server') return { days: SERVER_DAYS[clock], by: 'server' } as const;
      return { days: asked === 'never' ? null : asked, by: 'factory' } as const;
    };
    const retention = { succeeded: of('succeeded'), failed: of('failed'), transcripts: of('transcripts') };
    return HttpResponse.json({
      factory: params.name,
      dryRun: new URL(request.url).searchParams.get('dryRun') === 'All',
      retention,
      past: await past(retention),
    } satisfies FactoryRetention);
  });

/**
 * What the roles answer of setting how long the factory `name` keeps folders, as the cache holds it.
 * @param name The factory's name.
 * @param may Whether the person may.
 */
export const mayRetain = (name: string, may: 'yes' | 'no' = 'yes') => {
  const asked = retentionAsked(name);
  return [mayQuery([asked]).queryKey, { [mayKey(asked)]: { may, roles: [] } }] as const;
};

/** The cache a page story draws over: the factory, and what its parts read. */
export const settingsSeeded = (factory: Factory, rules: string | null = RULES_WORDS, rulesError: string | null = null, nemiaOn = true) =>
  seeded([
    [factoriesQuery.queryKey, [factory]],
    [factoryProgramsQuery(FACTORY).queryKey, programs(factory.untrusted.length > 0)],
    mayRestart(programs(factory.untrusted.length > 0)),
    mayRestart(programs(true).filter(({ status }) => status?.phase === 'Down')),
    [factoryRulesQuery(FACTORY).queryKey, rulesAnswer(rules, rulesError)],
    [factoryInstructionQuery(FACTORY).queryKey, instructionAnswer(NEMIA_WORDS)],
    [factoryTriggersQuery(FACTORY).queryKey, []],
    [secretsQuery(factory.name).queryKey, []],
    mayRetain(factory.name),
    [nemiaQuery.queryKey, { ...nemiaStatus(null), bindings: nemiaOn ? [{ factory: FACTORY, binding: 'nemia', role: 'edit' }] : [] }],
  ]);
