/**
 * What a factory's settings page reads, typed by the board's views of `objects`: its programs, its rules and its instruction as the api
 * reads them, the factory in each of its states (`settingsFactory`) and the cache a page story is drawn over (`settingsSeeded`).
 */
import type { Program } from 'objects';
import {
  factoriesQuery,
  factoryInstructionQuery,
  factoryProgramsQuery,
  factoryRulesQuery,
  factorySchedulesQuery,
  factoryTriggersQuery,
  type Factory,
} from '../../src/lib/api/factories';
import { nemiaQuery } from '../../src/lib/api/nemia';
import { nemiaStatus } from './agents';
import { homeLine, rendered, volumes } from './factories';
import { factoryView, FACTORY, seeded } from './proposals';

/** A program of the factory, writing `writes`, its status as given. */
const program = (name: string, writes: string[], status: Program['status']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Program',
    metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { run: 'node $WF_CARRIED_FILES/writer.ts', writes },
    status,
  }) satisfies Program;

/** Its programs: one running, one waiting, and, where `down`, one down with why. */
export const programs = (down: boolean) => [
  program('ci-watch', ['ci'], { phase: 'Running', restarts: 0, since: '2026-12-10T08:00:00.000Z' }),
  program('land', ['landed', 'turn'], { phase: 'Waiting', restarts: 0, since: '2026-12-10T08:00:00.000Z', message: 'waiting for a slot' }),
  ...(down ? [program('base-ci', ['base-ci'], { phase: 'Down', restarts: 3, since: '2026-12-10T09:00:00.000Z', message: 'base-ci exited 1: gh is not logged in' })] : []),
];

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

/** The cache a page story draws over: the factory, and what its parts read. */
export const settingsSeeded = (factory: Factory, rules: string | null = RULES_WORDS, rulesError: string | null = null, nemiaOn = true) =>
  seeded([
    [factoriesQuery.queryKey, [factory]],
    [factoryProgramsQuery(FACTORY).queryKey, programs(factory.untrusted.length > 0)],
    [factoryRulesQuery(FACTORY).queryKey, rulesAnswer(rules, rulesError)],
    [factoryInstructionQuery(FACTORY).queryKey, instructionAnswer(NEMIA_WORDS)],
    [factorySchedulesQuery(FACTORY).queryKey, []],
    [factoryTriggersQuery(FACTORY).queryKey, []],
    [nemiaQuery.queryKey, { ...nemiaStatus(null), bindings: nemiaOn ? [{ factory: FACTORY, binding: 'nemia', role: 'edit' }] : [] }],
  ]);
