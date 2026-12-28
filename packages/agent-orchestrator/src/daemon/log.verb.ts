/**
 * The daemon's log, a page at a time (`DaemonLog`, from `objects`): its last lines, or those before or after a position an earlier page
 * gave. The process that answers is the daemon, so it reads where its own output goes (`daemonLogPlace`, log.ts), whichever way it was
 * started: a file by the runtime's bounded read of one that grows, or systemd's journal by `journalctl`. The log is of every factory of the
 * machine, so who may read it is the api's to hold apart from the daemon's other reads (`daemon/log`).
 */
import os from 'node:os';
import path from 'node:path';
import { Context, Effect } from 'effect';
import { DAEMON_LOG_PAGE, type DaemonLog } from 'objects';
import type { LogFile, LogUnit } from '../../contracts/daemon-log-place.contract.ts';
import { checkOutputLines } from '../check-output/check-output.ts';
import { DAEMON_LOG } from '../demand/demand.ts';
import { noLogFixes } from '../fixes/index.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { filePage, tried } from '../runtime-client.ts';
import { launchdLogs } from '../service/index.ts';
import { unitsOf } from '../service/service.store.ts';
import { countOf } from '../transcript-page/transcript-page.ts';
import { holderAgainst } from './daemon.ts';
import { daemonStanding } from './daemon.store.ts';
import {
  DAEMON_LOG_BYTES,
  daemonLogAsked,
  daemonLogDigest,
  daemonLogPlace,
  daemonLogPositionOf,
  daemonLogPositionText,
  journalArgs,
  type DaemonLogPosition,
  type DaemonOutput,
} from './log.ts';
import { journalRead, JournalUnread, outputSeen } from './log.store.ts';

/** What a read of the log asks, as its query or its command line spells it. */
export type DaemonLogQuery = {
  readonly from?: string | undefined;
  readonly before?: string | undefined;
  readonly limit?: string | undefined;
};

/** What the read reaches of the machine: what the process sees of its output, and the program that reads the journal. */
export type DaemonLogHostShape = { readonly seen: (home: string) => DaemonOutput; readonly journalctl: string };

/** The files launchd writes the output of the user's agents to. */
const agentLogs = () => {
  const user = os.homedir();
  return unitsOf(path.join(user, 'Library', 'LaunchAgents')).map(({ name }) => launchdLogs(user, name));
};

/** The machine as it is, unless a test gives another. */
export const DaemonLogHost = Context.Reference<DaemonLogHostShape>('agent-orchestrator/DaemonLogHost', {
  defaultValue: () => ({ seen: (home) => outputSeen(home, process.env.JOURNAL_STREAM, agentLogs()), journalctl: 'journalctl' }),
});

/** The refusal of the query's key `field`, in `message`'s words. */
const refusedFor = (field: keyof DaemonLogQuery, message: string) =>
  new Invalid({ details: { causes: [{ reason: 'FieldValueInvalid', field: `query.${field}` }] }, message });

/** The refusal of a daemon whose output is kept nowhere a read finds, naming the file of the store `home` that every system finds. */
const nowhere = (home: string) =>
  new NotFound({
    details: { causes: [{ reason: 'FieldValueNotFound', field: 'daemon.log' }], remedies: noLogFixes(path.join(home, DAEMON_LOG)) },
    message: 'this daemon keeps no log that can be found: its output goes to a terminal, a pipe or a file Nemia does not know',
  });

/** The refusal of a read asked of a process that is not the daemon, naming where the daemon `file` is. */
const heldElsewhere = (file: { readonly pid: number; readonly url?: string; readonly cwd: string }) =>
  new Conflict({
    details: { causes: [{ reason: 'StoreHeld' }] },
    message: `the daemon is another process, pid ${file.pid}, and its log is not this one's to read: ask ${
      file.url === undefined ? `where it was started, in ${file.cwd}` : `it at ${file.url}`
    }.`,
  });

/** The refusal of a text that spells no position of this log. */
const noPosition = (key: 'from' | 'before', query: DaemonLogQuery) =>
  refusedFor(
    key,
    `${key} ${JSON.stringify(query[key])} is no position: pass one a page of this log gave, or leave it out for the last lines`,
  );

/** The position the query's `key` spells, null where it gives none, or its refusal. */
const positionOf = (key: 'from' | 'before', query: DaemonLogQuery) => {
  const text = query[key];
  return text === undefined || text === '' ? null : (daemonLogPositionOf(text) ?? noPosition(key, query));
};

/** The refusal of a read asked wrong (`daemonLogAsked`), naming the key to change. */
const refusedRead = (refused: 'positions' | 'limit' | 'moved', query: DaemonLogQuery) => {
  switch (refused) {
    case 'positions':
      return refusedFor(
        'before',
        'from and before each name a place to read: pass before=<position> for the lines before one, or from=<position> to read on from one, not both',
      );
    case 'limit':
      return refusedFor(
        'limit',
        `limit ${JSON.stringify(query.limit)} is no whole number from 1: pass limit=<n>, or leave it out for ${DAEMON_LOG_PAGE.byDefault} lines`,
      );
    case 'moved': {
      const named = query.before ? 'before' : 'from';
      return refusedFor(
        named,
        `${named} ${query[named]} is a position in what the daemon printed before its log moved, by a restart or a file begun again: leave it out for the last lines`,
      );
    }
  }
};

/** What a page is asked, once its ask is judged: the place's digest, one position at most, and how many lines. */
type PageAsked = {
  readonly place: string;
  readonly from: DaemonLogPosition | null;
  readonly before: DaemonLogPosition | null;
  readonly lines: number;
};

/** The byte of a file a position names, for the read's key `key`: nothing for none. */
const byteAt = (key: 'from' | 'before', position: DaemonLogPosition | null) =>
  position !== null && 'byte' in position ? { [key]: position.byte } : {};

/**
 * A page of a log kept in `file`; none where the file has gone since it was seen. A position past the file's end is of a file emptied in
 * place since, which keeps its identity, so it is refused as moved; one the file has grown past again cannot be told apart.
 */
const fileLog = Effect.fnUntraced(function* (file: LogFile, { place, from, before, lines }: PageAsked, query: DaemonLogQuery) {
  const page = yield* tried(() =>
    filePage(file.path, { ...byteAt('from', from), ...byteAt('before', before), lines, bytes: DAEMON_LOG_BYTES }),
  );
  if (page === undefined) return undefined;
  const position = from ?? before;
  if (position !== null && 'byte' in position && position.byte > page.size) return yield* Effect.fail(refusedRead('moved', query));
  const at = (byte: number) => daemonLogPositionText({ place, byte });
  return {
    source: 'file',
    name: file.path,
    lines: checkOutputLines(page.text, undefined).map((line) => line.text),
    ...(page.from === 0 ? {} : { before: at(page.from) }),
    next: at(page.to),
  } satisfies DaemonLog;
});

/** A page of a log the journal keeps under `unit`, oldest first: read back from the end or from `before`, or on from `from`. */
const journalLog = Effect.fnUntraced(function* (program: string, unit: LogUnit, { place, from, before, lines }: PageAsked) {
  const position = from ?? before;
  const cursor = position !== null && 'cursor' in position ? position.cursor : null;
  const args = journalArgs(unit, { back: from === null, cursor });
  const { entries, more } = yield* journalRead(program, args, { lines, bytes: DAEMON_LOG_BYTES });
  if (cursor === null && entries.length === 0)
    return yield* Effect.fail(
      new JournalUnread({
        message: `journalctl shows this user nothing of ${unit.name}: keep the journal on disk (Storage=persistent in journald.conf), or add the user who runs the daemon to the group systemd-journal, then restart it`,
      }),
    );
  const page = from === null ? [...entries].reverse() : entries;
  const [first, last] = [page[0], page.at(-1)];
  const at = (one: string) => daemonLogPositionText({ place, cursor: one });
  const earlier = first !== undefined && (from !== null || more);
  const next = last?.cursor ?? (from === null ? null : cursor);
  const answered: DaemonLog = {
    source: 'journal',
    name: unit.name,
    lines: page.map((entry) => entry.text),
    ...(earlier ? { before: at(first.cursor) } : {}),
    ...(next === null ? {} : { next: at(next) }),
  };
  return answered;
});

/**
 * A page of the daemon's log (`DaemonLog`): its last lines, the lines `before` a position or those on `from` one, `limit` of them or
 * `DAEMON_LOG_PAGE`'s default. Refused `Conflict` where another process is the daemon, `NotFound` where its output is kept nowhere, and
 * `Invalid` for a read that names two positions, a count that is none, or a position the log has moved from. A journal that does not answer
 * fails with `JournalUnread`.
 * @param home The store's root folder.
 * @param query What the read asks.
 */
export const daemonLog = Effect.fn('daemonLog')(function* (home: string, query: DaemonLogQuery) {
  const host = yield* DaemonLogHost;
  const holder = holderAgainst(daemonStanding(home), process.pid);
  if (holder !== undefined) return yield* Effect.fail(heldElsewhere(holder.file));
  const kept = daemonLogPlace(host.seen(home));
  if (kept.kind === 'nowhere') return yield* Effect.fail(nowhere(home));
  const from = positionOf('from', query);
  if (from instanceof Invalid) return yield* Effect.fail(from);
  const before = positionOf('before', query);
  if (before instanceof Invalid) return yield* Effect.fail(before);
  const place = daemonLogDigest(kept);
  const ask = { from: from?.place ?? null, before: before?.place ?? null, limit: countOf(query.limit) };
  const read = daemonLogAsked(ask, place, DAEMON_LOG_PAGE);
  if ('refused' in read) return yield* Effect.fail(refusedRead(read.refused, query));
  const position = from ?? before;
  if (position !== null && 'cursor' in position !== (kept.kind === 'journal'))
    return yield* Effect.fail(noPosition(from === null ? 'before' : 'from', query));
  const asked = { place, from, before, lines: read.lines };
  if (kept.kind === 'journal') return yield* journalLog(host.journalctl, kept.unit, asked);
  return (yield* fileLog(kept.file, asked, query)) ?? (yield* Effect.fail(nowhere(home)));
});
