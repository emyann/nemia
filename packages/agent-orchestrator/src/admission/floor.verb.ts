/**
 * The reads beside the floor of an agent's call (`floorOf`, floor.ts), as `admit.verb.ts` reads them beside admission: for a request the
 * api takes from an agent (a session's, a command node's, a program's or a standing token's), the class of the command its endpoint
 * serves for an agent (`requestClassOf`), the factory it acts in and that factory's level, whether it answers what waits on the person
 * (admission's `askedOf`) and whether a rule the person confirmed for the agent lets it through at `auto` (admission's `policyAllows`),
 * each read afresh on each request; then the floor's answer (`agentFloor`). The person's own calls are never judged here.
 */
import { Effect, Result } from 'effect';
import { OWNER_USER } from 'objects';
import type { ProposalCaller } from '../caller/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { levelOfFactory, runFactory } from '../level/levels.verb.ts';
import { NEMIA_FLOOR } from '../nemia/index.ts';
import { askedOf, policyAllows, type AdmissionEntry, type Typed } from './admission.ts';
import { policyReadOf, waitRead } from './admit.verb.ts';
import { requestClassOf } from './class.ts';
import { floorOf, type FloorAnswer, type FloorCall } from './floor.ts';

/**
 * A request as the floor reads it: its HTTP method, and the parts its endpoint decoded — its path's `params`, its `query` and its
 * `payload` — of which the floor reads a run (`runId`, or a run's `name` under `/runs/`, `run` naming the endpoint's group), a step
 * (`step`), a factory (`namespace`, `?factory=`, or a factory's `name` under `factories`) and a retry's or an approval's raise and round.
 */
export type FloorRequest = {
  readonly method: string;
  readonly group: string;
  readonly params?: unknown;
  readonly query?: unknown;
  readonly payload?: unknown;
};

/**
 * The level an agent's call must find the factory it acts in at, as Nemia's own session, which acts store-wide, is admitted at
 * (`NEMIA_FLOOR`, its hook's `--at-least`): a factory below it is left alone. A session's call into its own factory needs none: its own
 * team works at every level.
 */
export const FLOOR_LEAST = NEMIA_FLOOR;

/** `value` as a record of its keys, or an empty one where it is none. */
const keysOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Readonly<Record<string, unknown>>) : {};

/** The text under `key` of `record`, or undefined where it holds none. */
const textAt = (record: Readonly<Record<string, unknown>>, key: string) => {
  const value = record[key];
  return typeof value === 'string' && value !== '' ? value : undefined;
};

/** The run, the step and the factory `request` names, as its endpoint's parts carry them. */
function namedBy(request: FloorRequest) {
  const params = keysOf(request.params);
  const query = keysOf(request.query);
  const run = textAt(params, 'runId') ?? (request.group === 'runs' ? textAt(params, 'name') : undefined);
  const step = textAt(params, 'step');
  const factory =
    textAt(params, 'namespace') ?? textAt(query, 'factory') ?? (request.group === 'factories' ? textAt(params, 'name') : undefined);
  return {
    ...(run === undefined ? {} : { run }),
    ...(step === undefined ? {} : { step }),
    ...(factory === undefined ? {} : { factory }),
  };
}

/**
 * The words an answer's body says as the command line says them, which admission reads: a retry's `--round` and a raise of a cap
 * (`--budget`), a retry's own or an approval's of a step after its gate.
 */
function wordsOf(payload: unknown) {
  const body = keysOf(payload);
  const budgets = Array.isArray(body.budgets) ? body.budgets.map(keysOf) : [];
  return [
    ...(body.round === true ? ['--round'] : []),
    ...(typeof body.budget === 'number' ? ['--budget', String(body.budget)] : []),
    ...budgets.flatMap((b) => ['--budget', `${String(b.step)}=${String(b.usd)}`]),
  ];
}

/** The level of the factory `factory`, or `manual` where it does not read: what admission reads of a factory it cannot. */
const levelRead = (factory: string) =>
  Effect.map(Effect.result(levelOfFactory(factory)), (level) => (Result.isSuccess(level) ? level.success : ('manual' as const)));

/**
 * Whether the answer `typed` waits on the person, and whether a rule the person confirmed for the caller lets it through, each read afresh.
 * @param caller Who calls: a user by its name, or an agent by its name.
 * @param entry The table's entry the request is served as.
 * @param typed The command the request is, as typed.
 * @param named The run and the step the request names.
 */
const answerRead = Effect.fnUntraced(function* (
  caller: ProposalCaller,
  entry: AdmissionEntry,
  typed: Typed,
  named: ReturnType<typeof namedBy>,
) {
  const wait = named.run === undefined || named.step === undefined ? undefined : yield* Effect.result(waitRead(named.run, named.step));
  const waitOf = () => (wait === undefined ? undefined : Result.isSuccess(wait) ? wait.success : `is not there: ${wait.failure.message}`);
  const waits = askedOf(typed, waitOf) !== undefined;
  const ruled =
    waits &&
    policyAllows(
      typed,
      [entry],
      yield* policyReadOf([typed], [entry], caller.kind === 'agent' ? caller.agent : caller.name, yield* StoreRoot),
    );
  return { waits, ruled };
});

/**
 * The floor's answer for `request`, served as the command `entry` (the strictest of the table's entries that link its endpoint, or one
 * classed by its method where none does), for `caller`: `undefined` for the person, whose calls no floor judges. The factory it acts in is
 * its run's where it names one that reads, else the one it names; a call needs the level Nemia's session does (`FLOOR_LEAST`), but for a
 * session's call into its own factory, which needs `manual`. An answer naming no run and step waits on the person, as admission asks of
 * one; every read is made on this request, none kept.
 */
export const agentFloor = Effect.fnUntraced(function* (caller: ProposalCaller, entry: AdmissionEntry, request: FloorRequest) {
  if (caller.kind === 'user' && caller.name === OWNER_USER) return undefined;
  const named = namedBy(request);
  const ran = named.run === undefined ? undefined : yield* Effect.result(runFactory(named.run));
  const factory = ran !== undefined && Result.isSuccess(ran) ? ran.success : (named.factory ?? null);
  const level = factory === null ? null : yield* levelRead(factory);
  const resolved = requestClassOf(entry, request) satisfies FloorCall['class'];
  const typed: Typed = {
    name: entry.name,
    class: resolved,
    args: [...(named.run === undefined ? [] : [named.run]), ...(named.step === undefined ? [] : [named.step]), ...wordsOf(request.payload)],
  };
  const { waits, ruled } = resolved === 'answer' ? yield* answerRead(caller, entry, typed, named) : { waits: false, ruled: false };
  const own = caller.kind === 'agent' && caller.factory !== null && factory === caller.factory;
  const call: FloorCall = { class: resolved, level, least: own ? 'manual' : FLOOR_LEAST, waits, ruled };
  return floorOf(call, { asks: caller.kind === 'agent' && (caller.asks ?? false) }) satisfies FloorAnswer;
});
