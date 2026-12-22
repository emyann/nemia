/**
 * The write record's pure core: whether an entry is in a read (`auditKept`, proved by `contracts/audit.contract.ts`), how long entries are
 * kept (`AUDIT_KEPT_DAYS`), and the entry a request makes (`auditEventOf`), in the shape of Kubernetes' audit Event: who made it as
 * `reviewOf` names them, the object it was aimed at, how it was answered, the words given with it (`saidKept`) and its take-back (a
 * write that was answered is taken back; one refused has nothing to take back). A request that presented no token is the
 * user `system:anonymous` in the group `system:unauthenticated`, with no actor, as Kubernetes records one.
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
  /** The path's parameters by name (`namespace`, `name`, `step`). */
  readonly params: Readonly<Record<string, string>>;
  /** What of the body a take-back reads: `off`, `round`, `base` and the `step` of a refresh. */
  readonly body: { readonly off: boolean; readonly round: boolean; readonly base: boolean; readonly step: string | null };
  /** The words the caller gave with the write (a pause's why, an approval's message); null or left out where none were. */
  readonly said?: string | null;
  readonly code: number;
};

/** The most characters of a caller's words an entry keeps. */
export const SAID_KEPT = 280;

/**
 * The words an entry keeps of what a caller said: trimmed, their line breaks made spaces, cut at `SAID_KEPT` with an ellipsis; null for
 * none.
 * @param said The words as the body gave them.
 */
export function saidKept(said: string | null | undefined) {
  const words = (said ?? '').replace(/\s+/g, ' ').trim();
  if (words === '') return null;
  return words.length <= SAID_KEPT ? words : `${words.slice(0, SAID_KEPT - 1)}…`;
}

const ANONYMOUS = { username: 'system:anonymous', groups: ['system:unauthenticated'] } as const;

/**
 * The entry a write makes. Pure.
 * @param input The request, its caller and how it was answered.
 */
export function auditEventOf(input: AuditInput) {
  const { params } = input;
  const run = input.endpoint.startsWith('runs.') ? (params.name ?? null) : null;
  const step = input.endpoint === 'runs.refresh' ? input.body.step : (params.step ?? null);
  const success = input.code >= 200 && input.code < 300;
  const said = saidKept(input.said);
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
      ...(params.name === undefined ? {} : { name: params.name }),
      ...(step === null ? {} : { step }),
    },
    responseStatus: { code: input.code, status: success ? 'Success' : 'Failure' },
    ...(said === null ? {} : { said }),
    ...(back === null ? {} : { takeBack: { command: takeBackCommand(back.of, back.run, back.step ?? '<step>').replace(' <step>', '') } }),
  } satisfies AuditEventRecord;
}
