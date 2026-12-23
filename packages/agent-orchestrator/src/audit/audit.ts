/**
 * The write record's pure core: whether an entry is in a read (`auditKept`, proved by `contracts/audit.contract.ts`), how long entries are
 * kept (`AUDIT_KEPT_DAYS`), and the entry a request makes (`auditEventOf`), in the shape of Kubernetes' audit Event: who made it as
 * `reviewOf` names them, the object it was aimed at, how it was answered and its take-back (a write that was answered is taken back; one
 * refused has nothing to take back), or that it is itself the take-back of an earlier one, and the words given with it, on one line and
 * cut (`wordsKept`). A request that presented no token is the user `system:anonymous` in the group `system:unauthenticated`, with no
 * actor, as Kubernetes records one.
 */
import type { AuditKeptOf } from '../../contracts/audit.contract.ts';
import type { ResourceVerb } from 'objects';
import { actorOf, type ProposalCaller } from '../caller/index.ts';
import { reviewOf } from '../token/index.ts';
import { takeBackCommand, writeTakeBack } from '../take-back/take-back.ts';
import type { AuditEventRecord } from './audit.model.ts';

/** How many days the entries are kept. */
export const AUDIT_KEPT_DAYS = 30;

/**
 * Whether an entry is in a read that asks for one user's writes since a time, each left out for every user and every entry.
 * @param entry The recorded write.
 * @param asked The user whose writes are read, and the time since, each null for all.
 * @public
 */
export const auditKept: AuditKeptOf = (entry, asked) =>
  (asked.user === null || entry.username === asked.user) && (asked.since === null || entry.at >= asked.since);

/** What the api tells of a request that wrote, past its caller gate and answered. */
export type AuditInput = {
  /** Who made it, or null where no token was presented. */
  readonly caller: ProposalCaller | null;
  readonly auditID: string;
  /** When the request reached the api, in milliseconds since the epoch. */
  readonly received: number;
  /** When it was answered, in milliseconds since the epoch. */
  readonly answered: number;
  readonly path: string;
  readonly verb: ResourceVerb;
  /** The endpoint that served it, `<group>.<endpoint>`. */
  readonly endpoint: string;
  readonly resource: string;
  readonly subresource: string | null;
  /** The path's parameters by name (`namespace`, `name`, `step`; `factory` where a factory's own path names it so). */
  readonly params: Readonly<Record<string, string>>;
  /** What of the body a take-back reads: `off`, `round`, `base` and the `step` of a refresh. */
  readonly body: { readonly off: boolean; readonly round: boolean; readonly base: boolean; readonly step: string | null };
  /** The words given with the write, as they were sent, or null where none were or the endpoint takes none. */
  readonly words: string | null;
  readonly code: number;
};

/** The most characters of a write's words an entry keeps. */
const WORDS_MOST = 300;

/** A write's words as an entry keeps them: on one line, cut at `WORDS_MOST` with an ellipsis; null where they say nothing. */
const wordsKept = (words: string | null) => {
  const line = Array.from((words ?? '').replace(/\s+/g, ' ').trim());
  if (line.length === 0) return null;
  return line.length > WORDS_MOST ? `${line.slice(0, WORDS_MOST - 1).join('')}…` : line.join('');
};

/** The name of what a write was aimed at: the path's `name`, or its `factory` where a factory's own path calls it so. */
const nameOf = ({ resource, params }: AuditInput) => params.name ?? (resource === 'factories' ? params.factory : undefined);

/** Whether a write is itself the take-back of an earlier one: `off`, which a refresh takes with `base` alone. */
const isTakeBack = ({ endpoint, body }: AuditInput) => body.off && (endpoint !== 'runs.refresh' || body.base);

const ANONYMOUS = { username: 'system:anonymous', groups: ['system:unauthenticated'] } as const;

/**
 * The entry a write makes. Pure.
 * @param input The request, its caller and how it was answered.
 */
export function auditEventOf(input: AuditInput) {
  const { params } = input;
  const run = input.endpoint.startsWith('runs.') ? (params.name ?? null) : null;
  const step = input.endpoint === 'runs.refresh' ? input.body.step : (params.step ?? null);
  const name = nameOf(input);
  const words = wordsKept(input.words);
  const success = input.code >= 200 && input.code < 300;
  const back = !success
    ? null
    : writeTakeBack({ endpoint: input.endpoint, run, step, off: input.body.off, round: input.body.round, base: input.body.base });
  return {
    auditID: input.auditID,
    requestReceivedTimestamp: new Date(input.received).toISOString(),
    stageTimestamp: new Date(input.answered).toISOString(),
    requestURI: input.path,
    verb: input.verb,
    endpoint: input.endpoint,
    user: input.caller === null ? { ...ANONYMOUS, groups: [...ANONYMOUS.groups] } : reviewOf(input.caller).status.userInfo,
    ...(input.caller === null ? {} : { actor: actorOf(input.caller) }),
    objectRef: {
      resource: input.resource,
      ...(input.subresource === null ? {} : { subresource: input.subresource }),
      ...(params.namespace === undefined ? {} : { namespace: params.namespace }),
      ...(name === undefined ? {} : { name }),
      ...(step === null ? {} : { step }),
    },
    responseStatus: { code: input.code, status: success ? 'Success' : 'Failure' },
    ...(words === null ? {} : { words }),
    ...(isTakeBack(input) ? { takesBack: true } : {}),
    ...(back === null ? {} : { takeBack: { command: takeBackCommand(back.of, back.run, back.step ?? '<step>').replace(' <step>', '') } }),
  } satisfies AuditEventRecord;
}
