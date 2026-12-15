/**
 * The programs over the Audit door: a write recorded (`auditRecorded`), the record read by user and since when, newest first, a page at a
 * time (`auditRead`), and the days past their keeping swept (`auditSwept`). The api records and reads; the tick sweeps. A verb of the
 * door alone: it reads the store through it and the runtime not at all.
 */
import crypto from 'node:crypto';
import { Clock, Effect } from 'effect';
import { LIST_PAGE, type AuditEventList } from 'objects';
import { Invalid } from '../refusal/refusal.ts';
import { pageOf } from '../object/page.ts';
import { AUDIT_KEPT_DAYS, auditEventOf, auditKept, type AuditInput } from './audit.ts';
import { AuditDoor } from './audit.store.ts';

const DAY_MS = 86_400_000;

/** What the api tells of a write: `AuditInput`, without the id and the time it was answered, which the program makes. */
export type AuditRecordedInput = Omit<AuditInput, 'auditID' | 'answered'>;

/**
 * A write recorded as one entry, answered at the program's clock under an id of its own.
 * @param input The request, its caller and how it was answered.
 */
export const auditRecorded = (input: AuditRecordedInput) =>
  Effect.gen(function* () {
    const answered = yield* Clock.currentTimeMillis;
    const event = auditEventOf({ ...input, auditID: crypto.randomUUID(), answered });
    yield* (yield* AuditDoor).events.record(event);
  });

/** What a read of the record asks: one user's writes (undefined: everyone's), since a time (an ISO 8601 time), a page of `limit`. */
export type AuditAsked = {
  readonly user?: string | undefined;
  readonly since?: string | undefined;
  readonly limit: number | null;
  readonly continue?: string | undefined;
};

/**
 * The record read: the entries that `auditKept` keeps for the user and time asked, newest first, a page of `limit` after `continue`;
 * `Invalid` for a `since` that is no time, naming the form.
 * @param asked The user, the time and the page asked.
 */
export const auditRead = (asked: AuditAsked) =>
  Effect.gen(function* () {
    const since = asked.since === undefined ? null : Date.parse(asked.since);
    if (since !== null && Number.isNaN(since))
      return yield* new Invalid({
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.since' }] },
        message: `since ${asked.since} is no time: pass an ISO 8601 time, as since=2026-12-06T08:00:00Z, or leave since out for every entry kept.`,
      });
    const day = since === null ? null : new Date(since).toISOString().slice(0, 10);
    const user = asked.user ?? null;
    const found = yield* (yield* AuditDoor).events.since(day, user);
    const kept = found
      .filter((e) => auditKept({ at: Date.parse(e.requestReceivedTimestamp), username: e.user.username }, { user, since }))
      .sort((a, b) => keyOf(b).localeCompare(keyOf(a)));
    const page = pageOf(kept, keyOf, { limit: asked.limit, continue: asked.continue }, LIST_PAGE, true);
    if (page instanceof Invalid) return yield* page;
    return {
      apiVersion: 'nemia/v1',
      kind: 'AuditEventList',
      metadata: { remainingItemCount: page.remainingItemCount, ...(page.continue === undefined ? {} : { continue: page.continue }) },
      items: page.items,
    } satisfies AuditEventList;
  });

/** The key an entry is ordered by: when it arrived, then its id. */
const keyOf = (e: { readonly requestReceivedTimestamp: string; readonly auditID: string }) => `${e.requestReceivedTimestamp}-${e.auditID}`;

/**
 * The days before the last `AUDIT_KEPT_DAYS` removed. Level-triggered: it reads the rows and takes what is old.
 * @param now The pass's clock.
 */
export const auditSwept = (now: Date) =>
  Effect.flatMap(AuditDoor, (door) =>
    door.events.removeDaysBefore(new Date(now.getTime() - AUDIT_KEPT_DAYS * DAY_MS).toISOString().slice(0, 10)),
  );
