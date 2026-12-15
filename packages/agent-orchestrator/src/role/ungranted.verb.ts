/**
 * The programs over the Ungranted door: a call no role granted recorded once (`ungrantedRecorded`), the old days' records swept
 * (`ungrantedSwept`), every record read (`ungrantedOf`, for the feed and the access switch), and the records counted as objects
 * (`ungrantedCallsList`, `ungrantedCallGet`). The api records; the tick reads and sweeps. A verb of the door alone: it reads the store
 * through it and the runtime not at all.
 */
import crypto from 'node:crypto';
import { Effect } from 'effect';
import { API_VERSION, type UngrantedCall } from 'objects';
import { valueVersion } from '../digest/digest.ts';
import { NotFound } from '../refusal/refusal.ts';
import type { GrantRequest } from '../../contracts/role-grant.contract.ts';
import type { TokenSubject } from '../../contracts/session-caller.contract.ts';
import { UngrantedDoor } from './ungranted.store.ts';
import type { UngrantedRecord } from './ungranted.model.ts';
import { ungrantedGroupsOf } from './ungranted.ts';

/** How many days the records outside a run are kept. */
const UNGRANTED_KEPT_DAYS = 30;

const DAY_MS = 86_400_000;

/** Who called, as a record names it: what its token was minted for, its name, factory, run, workflow and step. */
export type UngrantedCaller = {
  readonly holds: TokenSubject;
  readonly name: string;
  readonly factory: string | null;
  readonly run: string | null;
  readonly workflow: string | null;
  readonly step: string | null;
};

/**
 * The digest one call is told from the next by: its caller, and the request it made.
 * @param record The record of the call.
 */
const digestOf = (record: UngrantedRecord) =>
  crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        record.subject.holds,
        record.subject.name,
        record.factory,
        record.run,
        record.step,
        record.request.verb,
        record.request.resource,
        record.request.subresource,
        record.request.name,
        record.request.factory,
        record.request.command,
      ]),
    )
    .digest('hex')
    .slice(0, 32);

/**
 * A call no role granted, recorded once: a call of the same caller, request and command that is already kept writes nothing. Answers
 * whether this call was new.
 * @param caller Who called.
 * @param request The request's attributes.
 * @param command The command the request serves, or null where it serves none.
 * @param now When the call was judged.
 */
export const ungrantedRecorded = (caller: UngrantedCaller, request: GrantRequest, command: string | null, now: Date = new Date()) =>
  Effect.gen(function* () {
    const record: UngrantedRecord = {
      subject: { holds: caller.holds, name: caller.name },
      factory: caller.factory,
      run: caller.run,
      workflow: caller.workflow,
      step: caller.step,
      request: {
        verb: request.verb,
        resource: request.resource,
        subresource: request.subresource,
        name: request.name,
        factory: request.factory,
        command,
      },
      at: now.toISOString(),
    };
    return yield* (yield* UngrantedDoor).calls.record(record, digestOf(record));
  });

/**
 * The records of the days before the last `UNGRANTED_KEPT_DAYS` removed. Level-triggered: it reads the keys and takes what is old.
 * @param now The pass's clock.
 */
export const ungrantedSwept = (now: Date) =>
  Effect.flatMap(UngrantedDoor, (door) =>
    door.calls.removeDaysBefore(new Date(now.getTime() - UNGRANTED_KEPT_DAYS * DAY_MS).toISOString().slice(0, 10)),
  );

/** Every record kept. */
export const ungrantedOf = Effect.flatMap(UngrantedDoor, (door) => door.calls.list());

/**
 * The calls no role granted as objects, counted by caller, place and call, most first: the list of a namespace is those whose request
 * reached its factory, and the store-wide one every call. An item is named by a digest of the call's row.
 * @param namespace The factory the request reached, or null for every call.
 */
export const ungrantedCallsList = (namespace: string | null) =>
  Effect.map(
    Effect.flatMap(UngrantedDoor, (door) => door.calls.list(namespace ?? undefined)),
    (kept) =>
      ungrantedGroupsOf(kept).map(({ row, firstAt, lastAt }) => {
        const name = crypto
          .createHash('sha256')
          .update(JSON.stringify([row.subject, row.factory, row.workflow, row.step, row.request]))
          .digest('hex')
          .slice(0, 32);
        const status = { ...row, lastAt };
        return {
          apiVersion: API_VERSION,
          kind: 'UngrantedCall',
          metadata: {
            name,
            ...(row.request.factory === null ? {} : { namespace: row.request.factory }),
            creationTimestamp: firstAt,
            resourceVersion: valueVersion({ status }),
          },
          status,
        } satisfies UngrantedCall;
      }),
  );

/**
 * The call no role granted named `name`, in the namespace whose factory its request reached (any where null); `NotFound`, naming the list,
 * where the records hold none.
 * @param namespace The factory the request reached, or null for any.
 * @param name The name the list gave it.
 */
export const ungrantedCallGet = (namespace: string | null, name: string) =>
  Effect.gen(function* () {
    const found = (yield* ungrantedCallsList(namespace)).find((call) => call.metadata.name === name);
    if (found === undefined)
      return yield* new NotFound({
        message: `no call no role granted is named ${name}: list them with nemia get ungrantedcalls.`,
        details: { kind: 'UngrantedCall', name },
      });
    return found;
  });
