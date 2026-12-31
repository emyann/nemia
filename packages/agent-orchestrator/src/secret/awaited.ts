/**
 * Which uses of a factory's Secrets await a value (`awaitedUses`), what is said of each with the command that sets it (`awaitedWords`), and
 * what a step waits for (`stepAwaits`): one judgement and one wording for the pass that holds a step, the beat that holds a program, the
 * row that lists it, a read of a Secret and a removal's answer. Pure.
 */
import type { AwaitedUses, SecretKey, SecretUse } from '../../contracts/secret-awaited.contract.ts';
import type { StepSpec } from '../step/step.ts';
import { stepUses } from './step-uses.ts';

/**
 * The uses of `uses` whose key has no value, in the order met (`secret-awaited.contract.ts`): what a read of a Secret, the answer of a
 * removal and the pass that holds a step all ask.
 * @param set Each key that has a value.
 * @param uses Each place that names a key.
 */
export const awaitedUses: AwaitedUses = (set, uses) =>
  uses.filter((use) => !set.some((key) => key.name === use.name && key.key === use.key));

/**
 * Where a factory's Secrets stand: each key that has a value, each use its servers make of one, and why its Secrets do not read, where one
 * does not.
 */
export type SecretsStanding = { readonly set: readonly SecretKey[]; readonly servers: readonly SecretUse[]; readonly unread?: string };

/** How each kind of use is said of the step or the program that waits. */
const GIVEN = {
  McpServer: (name: string) => `the MCP server ${name} is`,
  Step: () => 'it is',
  Program: () => 'it is',
  Check: (name: string) => `its check ${name.slice(name.lastIndexOf('/') + 1)} is`,
} as const satisfies Record<SecretUse['by']['kind'], (name: string) => string>;

/**
 * What a step or a program that waits for the key `use` names is said to wait for, with the command that sets it.
 * @param factory The factory whose Secret it is.
 * @param use The use that awaits a value.
 */
const awaitedWords = (factory: string, use: SecretUse) =>
  `waits for the key ${use.key} of the Secret ${use.name}, which ${GIVEN[use.by.kind](use.by.name)} given as ${use.by.as}: nemia factory secret set ${factory} ${use.name} ${use.key}, the value on stdin`;

/**
 * What is said of each of `uses` that awaits a value; where the Secrets do not read, that alone, in the store's words, for any use.
 * @param factory The factory whose Secrets are named.
 * @param standing Where its Secrets stand.
 * @param uses The uses asked about.
 */
export const awaitsSaid = (factory: string, standing: SecretsStanding, uses: readonly SecretUse[]) => {
  if (uses.length === 0) return [];
  if (standing.unread !== undefined) return [`waits for a Secret of ${factory}: ${standing.unread}`];
  return awaitedUses(standing.set, uses).map((use) => awaitedWords(factory, use));
};

/** What is added for a program that waits for a key its own role lets it set. */
export const FIRST_VALUE = 'Its role lets it set that key, but not before it starts: a person sets the first value';

/**
 * What the step `step` waits for before its session or its command starts, its MCP servers' keys among them, and before its checks do.
 * @param factory The run's factory.
 * @param standing Where its Secrets stand.
 * @param step The step, as the run froze it.
 */
export const stepAwaits = (factory: string, standing: SecretsStanding, step: StepSpec) => {
  const uses = stepUses(step.name, step);
  const servers = standing.servers.filter(({ by }) => step.agent?.mcp?.includes(by.name) === true);
  return {
    session: awaitsSaid(factory, standing, [...uses.filter(({ by }) => by.kind === 'Step'), ...servers]),
    checks: awaitsSaid(
      factory,
      standing,
      uses.filter(({ by }) => by.kind === 'Check'),
    ),
  };
};
