/**
 * What a factory's program printed, a page at a time (`ProgramLog`, from `objects`), read off the engine's task it runs as now: the last
 * lines of its latest start, the lines before or after a position an earlier page gave, or the last lines of an earlier start. Its stdout
 * holds both streams (`programFiling`). A read takes one bounded window of it (`PROGRAM_LOG_BYTES`), since a program's output has no end.
 * Of a program factories share, a factory reads the lines about it and those about none (`lineShownIn`), a page's places being the whole
 * output's.
 * A read the engine fails dies in the runtime's words (`asked`), which the api answers as `ReadFailed`.
 */
import { Effect } from 'effect';
import { PROGRAM_LOG_PAGE, type ProgramLog } from 'objects';
import { asked, type Engine } from '../../runtime-client.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { checkOutputLines } from '../../check-output/check-output.ts';
import { countOf } from '../../transcript-page/transcript-page.ts';
import {
  lineShownIn,
  PROGRAM_LOG_BYTES,
  programFilingOf,
  programLogAsked,
  programPositionOf,
  programPositionText,
} from '../../program/index.ts';
import { programStandAt } from '../../program/program.verb.ts';
import { programsKept } from '../../program/record.store.ts';
import { declaredProgram } from './program.verb.ts';

/** What a read of a program's log asks, as its query or its command line spells it. */
export type ProgramLogQuery = {
  readonly attempt?: string | undefined;
  readonly from?: string | undefined;
  readonly before?: string | undefined;
  readonly limit?: string | undefined;
};

/** The refusal of the query's key `field`, in `message`'s words. */
const refusedFor = (field: keyof ProgramLogQuery, message: string) =>
  new Invalid({ details: { causes: [{ reason: 'FieldValueInvalid', field: `query.${field}` }] }, message });

/** The position the query's `key` spells in the output of the task filed as `filing`, null where it gives none, or its refusal. */
const positionOf = (key: 'from' | 'before', query: ProgramLogQuery, filing: string) => {
  const text = query[key];
  if (text === undefined || text === '') return null;
  const position = programPositionOf(text);
  if (position === undefined)
    return refusedFor(
      key,
      `${key} ${JSON.stringify(text)} is no position: pass one a page of this log gave, or leave it out for the last lines`,
    );
  if (position.filing !== filing)
    return refusedFor(
      key,
      `${key} ${text} is a position in what the program printed before it was filed again, its declaration or its factory changed since, and that is no longer kept: leave it out for the last lines`,
    );
  return position;
};

/** The refusal of a read asked wrong (`programLogAsked`), naming the key to change and the `latest` start the program has. */
const refusedRead = (refused: 'places' | 'limit' | 'attempt', query: ProgramLogQuery, latest: number) => {
  switch (refused) {
    case 'places':
      return refusedFor(
        query.before ? 'before' : 'from',
        'attempt, from and before each name a place to read: pass attempt=<n> for the last lines of a start, before=<position> for the lines before one, or from=<position> to read on from one, one of them',
      );
    case 'limit':
      return refusedFor(
        'limit',
        `limit ${JSON.stringify(query.limit)} is no whole number from 1: pass limit=<n>, or leave it out for ${PROGRAM_LOG_PAGE.byDefault} lines`,
      );
    case 'attempt': {
      const named = (['attempt', 'from', 'before'] as const).find((key) => query[key]) ?? 'attempt';
      const has = latest === 0 ? 'has not started yet' : latest === 1 ? 'has started once' : `has started ${latest} times`;
      return refusedFor(
        named,
        `${named} ${JSON.stringify(query[named])} names no start of the program, which ${has}: leave it out for the latest`,
      );
    }
  }
};

/**
 * The places beside `page`, each spelled by `at`: the lines before it, unless it starts at the first or those are `gone`, and those to
 * come, unless nothing of the start is kept. A start with no page yet is read on from its first byte.
 */
const besideOf = (page: { from: number; to: number; size: number; gone?: true } | undefined, at: (byte: number) => string) => {
  if (page === undefined) return { next: at(0) };
  const next = { next: at(page.to) };
  if (page.gone) return { ...(page.size === 0 ? {} : next), gone: true as const };
  return page.from === 0 ? next : { before: at(page.from), ...next };
};

/**
 * Whether the byte `from` of what the start `attempt` of the task `id` printed is inside a line, or may be, the bytes before it being gone:
 * such a page's first line lost the opening that says which factory it is about, so a shared program's log leaves it out.
 */
const startsInsideALine = Effect.fnUntraced(function* (e: Engine, id: string, attempt: number, from: number) {
  if (from === 0) return false;
  const page = yield* asked('outputPage', e.outputPage(id, 'stdout', { attempt, before: from, lines: 1, bytes: 16 }));
  return page?.text.endsWith('\n') !== true;
});

/**
 * A page of what the program `name` of the factory `namespace` printed (`ProgramLog`): the last lines of its latest start, of the start
 * `attempt`, the lines `before` a position or those on `from` one, `limit` of them or `PROGRAM_LOG_PAGE`'s default; no line and no attempt
 * for a program not started yet. Where the lines before the page are no longer kept it says `gone`, with no position before it, and with
 * none to read on from where nothing of the start is. Refused `NotFound` for a program the factory does not declare, and `Invalid` for a
 * read that names two places, a count that is none, a start the program has not, or a position of an earlier filing.
 * @param e The engine the program's output is read from.
 * @param home The store's root folder.
 * @param namespace The factory's name.
 * @param name The program's name.
 * @param query What the read asks.
 */
export const programLog = Effect.fn('programLog')(function* (
  e: Engine,
  home: string,
  namespace: string,
  name: string,
  query: ProgramLogQuery,
) {
  const { id, shared } = yield* programStandAt(e, yield* programsKept(home), yield* declaredProgram(home, namespace, name));
  const filing = programFilingOf(id);
  const from = positionOf('from', query, filing);
  if (from instanceof Invalid) return yield* Effect.fail(from);
  const before = positionOf('before', query, filing);
  if (before instanceof Invalid) return yield* Effect.fail(before);
  const { attempts } = (yield* asked('view', e.view(id))).state;
  const latest = attempts.at(-1)?.n ?? 0;
  const ask = {
    attempt: countOf(query.attempt),
    from: from?.attempt ?? null,
    before: before?.attempt ?? null,
    limit: countOf(query.limit),
  };
  const read = programLogAsked(ask, latest, PROGRAM_LOG_PAGE);
  if ('refused' in read) return yield* Effect.fail(refusedRead(read.refused, query, latest));
  const { attempt, lines } = read;
  const unstarted: ProgramLog = { attempt: null, running: false, lines: [] };
  if (attempt === null) return unstarted;
  const place = { ...(from === null ? {} : { from: from.byte }), ...(before === null ? {} : { before: before.byte }) };
  const page = yield* asked('outputPage', e.outputPage(id, 'stdout', { attempt, ...place, lines, bytes: PROGRAM_LOG_BYTES }));
  const at = (byte: number) => programPositionText({ filing, attempt, byte });
  const printed = checkOutputLines(page?.text ?? '', undefined).map((line) => line.text);
  const cut = shared && page !== undefined && (yield* startsInsideALine(e, id, attempt, page.from));
  const answered: ProgramLog = {
    attempt,
    running: attempts.some((a) => a.n === attempt && a.ended === null),
    lines: shared ? printed.slice(cut ? 1 : 0).filter((line) => lineShownIn(line, namespace)) : printed,
    ...besideOf(page, at),
  };
  return answered;
});
