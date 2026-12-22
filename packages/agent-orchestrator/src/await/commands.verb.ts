/** `nemia wait`, an entry of the command table: the feed read from a cursor until a line its selectors take, or its bound (`waitFeed`). */
import { DRY_RUN_ALL, WAIT_WORDS } from 'objects';
import { Effect, Schema } from 'effect';
import { checked, type Served } from '../command/entry.verb.ts';
import type { Args } from '../command/command.ts';
import { Invalid } from '../refusal/refusal.ts';
import { parseSelectors, selectorsRefusal } from '../watch/selector.ts';
import { FeedDoor } from '../feed/feed.store.ts';
import { feedCursorRead } from '../feed/index.ts';
import { waitForBound } from './await.ts';
import { waitFeed, type WaitAnswer } from './await.verb.ts';

/** What `nemia wait` takes after its name: its usage in the help, and what every refusal of what was typed ends on. */
const WAIT_USAGE = '[-l <selector>]... [--from <cursor>] [--for <duration>] [--dry-run]';

/** The command line `nemia wait`'s refusals end on. */
const WAIT_FORM = `nemia wait ${WAIT_USAGE}`;

/** The refusal of a `--from` that is no cursor. */
const FROM_TAKES =
  'nemia wait --from takes a cursor a wait or nemia watch printed, as it printed it, or none for the ' + `feed's end: ${WAIT_FORM}`;

/**
 * What `nemia wait` takes: its selectors (`-l`, each given again for another), the cursor it reads from (`--from`), its bound
 * (`--for`), each as typed, and whether it is only checked (`--dry-run`) — the api's `GET /api/feed/wait` hands its query the same keys.
 */
export const WaitInput = Schema.Struct({
  selector: Schema.optionalKey(Schema.Array(Schema.String)),
  from: Schema.optionalKey(Schema.String),
  for: Schema.optionalKey(Schema.String),
  dryRun: Schema.optionalKey(Schema.Literal(DRY_RUN_ALL)),
});
export type WaitInput = typeof WaitInput.Type;

/** The selectors under `selector`, in the order given, or none. */
const selectorsOf = (args: Args | WaitInput) => {
  const value = args['selector'];
  return (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []) satisfies readonly string[] as readonly string[];
};

/** The text under `key`, or undefined where none was given. */
const textOf = (args: Args | WaitInput, key: 'from' | 'for') => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * Why `nemia wait`'s arguments are refused before the feed is read, or null: a selector the grammar refuses (`selectorsRefusal`),
 * a `--for` out of its form or refused by `waitBound` (`waitForBound`). A cursor is judged against the feed's end, as the handler
 * reads it.
 */
function waitArgsRefusal(args: Args | WaitInput) {
  const selectors = selectorsRefusal(selectorsOf(args));
  if (selectors !== undefined) return selectors;
  const bound = waitForBound(textOf(args, 'for'));
  return 'refusal' in bound ? `${bound.refusal} — ${WAIT_FORM}` : null;
}

/**
 * `nemia wait`: the feed's lines read from a cursor (the feed's end where none is given) until the first that a selector takes — every
 * line with none — or its bound, four minutes where none is given; it prints the lines it took and the cursor to wait again from, so a
 * line written between two waits is never lost. A dry run (`--dry-run`) refuses all a wait refuses, then answers at once, waiting for
 * nothing: `bound`, no lines, and the cursor the wait would start from. The api serves it as `GET /api/feed/wait`, calling this handler.
 */
export const WAIT: Served<WaitAnswer, WaitInput> = {
  ...WAIT_WORDS,
  input: WaitInput,
  handler: Effect.fnUntraced(function* (input: WaitInput) {
    yield* checked(waitArgsRefusal(input));
    const bound = waitForBound(input.for);
    if ('refusal' in bound)
      return yield* Effect.fail(
        new Invalid({ message: bound.refusal, details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.timeout' }] } }),
      );
    const selectors = parseSelectors(selectorsOf(input));
    const checkedAt = (cursor: number) => ({ ended: 'bound', lines: [], cursor }) satisfies WaitAnswer;
    if (input.from === undefined)
      return input.dryRun === undefined ? yield* waitFeed({ selectors, ms: bound.ms }) : checkedAt(yield* (yield* FeedDoor).lines.end());
    const end = yield* (yield* FeedDoor).lines.end();
    const at = feedCursorRead(input.from, end);
    if (at.kind === 'refused')
      return yield* Effect.fail(
        new Invalid({ message: FROM_TAKES, details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.from' }] } }),
      );
    if (at.kind === 'expired') return { ended: 'expired', lines: [], cursor: at.end } satisfies WaitAnswer;
    return input.dryRun === undefined ? yield* waitFeed({ selectors, ms: bound.ms, from: at.id }) : checkedAt(at.id);
  }),
};
