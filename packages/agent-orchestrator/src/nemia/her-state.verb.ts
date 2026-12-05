/**
 * Where Nemia is, gathered in one place: the levels, the keeper's record of her session (`readSession`, her tasks by `herTasks`), the
 * level file, her current task off the engine (its view, whether her session is live and idle, the words said to it, the questions it
 * holds), her subscription off the store, her folder's trust and her chat's files, and her state worked out of them (`nemiaStateOf`). The
 * keeper (`keep.verb.ts`) acts on what it gathers and `nemia level` (`level.verb.ts`) says it, so the two cannot read her from different
 * facts. A verb: its reads of files and of the engine are not the pure file's.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { levelsNow } from '../level/levels.verb.ts';
import { SubscriptionDoor } from '../subscription/subscription.store.ts';
import { asked, tried, trustedFolder, type Engine } from '../runtime-client.ts';
import { answersOwed, closesOwed, outboxOwed } from '../chat/say.verb.ts';
import { upOf } from '../chat/index.ts';
import { readAnswers, readOutbox } from '../chat/chat.store.ts';
import { herTasks, nemiaDir, readLevel, readSession, readUnkept, builtinDefinition } from './level.store.ts';
import {
  NEMIA_FLOOR,
  NEMIA_SELECTORS,
  NEMIA_SUBSCRIPTION,
  nemiaStateOf,
  outdatedOf,
  type HerSubscription,
  type HerTask,
  type NemiaFacts,
} from './nemia.ts';

/**
 * The latest of `times`, ISO times, in milliseconds, or null where none reads as one.
 * @param times The times, each an ISO time or undefined.
 */
export const latest = (times: readonly (string | undefined)[]) =>
  times.reduce<number | null>((max, at) => {
    const ms = at === undefined ? Number.NaN : Date.parse(at);
    return Number.isNaN(ms) || (max !== null && max >= ms) ? max : ms;
  }, null);

/**
 * Her subscription as the keeper reads it through the door: the task it tells, whether it carries her floor and whether her selectors
 * as they ship, or undefined where there is none. A file left out of the listing is the deliverer's to say.
 */
const herSubscription = Effect.fn('herSubscription')(function* () {
  const { listed } = yield* (yield* SubscriptionDoor).subscriptions.list();
  const sub = listed.find((s) => s.name === NEMIA_SUBSCRIPTION)?.subscription;
  return sub === undefined
    ? undefined
    : ({
        task: sub.task,
        scoped: sub.scope?.atLeast === NEMIA_FLOOR,
        selected: sub.selectors.join('\n') === NEMIA_SELECTORS.join('\n'),
      } satisfies HerSubscription);
});

/**
 * Whether her open session runs an older definition than the one built in, read afresh from her record in the store `home`
 * (`outdatedOf`), for the feed to say; undefined where the record or the folder cannot be read, so nothing is said.
 * @param home The store's root folder, whose `nemia/session.json` the keeper alone writes.
 */
export const outdatedNow = (home: string) => {
  try {
    return { outdated: outdatedOf(readSession(home), builtinDefinition()) };
  } catch {
    return undefined;
  }
};

/**
 * Where she is now, with what it was read from: the store (`home`), her folder (`dir`), the record (`record`), the keeper's record of a
 * failed beat (`unkept`), the level file, each
 * factory's level, her current task's id and its view where it is filed, its record (`task`), her subscription (`subscribed`), whether
 * her session is live (`up`) and idle (`idle`), when each word was said to it (`said`), whether it holds a question open (`asking`)
 * and the chat an ask whose mark no longer says what became of its call (`closing`), her chat's answers, whether the keeper marked her
 * task seen ended with no rest (`stoppedMarked`), whether her open session was filed with another definition than the one built in
 * (`outdated`), the facts her state is worked out of (`facts`) and the state (`state`).
 * A read that threw is the refusal it was thrown as.
 * @param e The engine her task is read off.
 */
export const herState = (e: Engine) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const dir = nemiaDir(home);
    const record = yield* tried(() => readSession(home));
    const id = (yield* tried(() => herTasks(home))).at(-1);
    const levelFile = yield* tried(() => readLevel(home));
    const factories = yield* levelsNow();
    const above = factories.some((row) => row.level !== 'manual');
    const seenView = id === undefined ? undefined : yield* asked('view', e.view(id));
    const view = seenView !== undefined && Boolean(seenView.state.filedAt) ? seenView : undefined;
    const task =
      view === undefined
        ? undefined
        : ({ settled: Boolean(view.state.settled), stopRequested: view.state.stopRequested } satisfies HerTask);
    const asks = view?.asks ?? [];
    const said = (view?.state.said ?? []).map((one) => one.at);
    const subscribed = yield* herSubscription();
    const answers = yield* tried(() => readAnswers(dir));
    const outbox = yield* tried(() => readOutbox(dir));
    const trusted = yield* tried(() => trustedFolder(DEFAULT_HARNESS, dir));
    const unkept = yield* tried(() => readUnkept(home));
    const owed = yield* tried(() => outboxOwed(dir));
    const answered = yield* tried(() => answersOwed(dir));
    const closing = view === undefined ? false : yield* tried(() => closesOwed(dir, view.asks));
    const seen = latest([record?.stoppedSeen]);
    const spoke = latest([...outbox.map((entry) => entry.at), ...answers.map((a) => a.at), levelFile?.asked]);
    const facts = {
      above,
      ...(id === undefined ? {} : { task: id }),
      ...(trusted === undefined ? {} : { trusted }),
      ...(unkept === undefined ? {} : { unkept: true }),
      rested: record?.rested !== undefined,
      heard: seen !== null && spoke !== null && spoke > seen,
      owed,
      answered,
    } satisfies NemiaFacts;
    return {
      home,
      dir,
      record,
      unkept,
      levelFile,
      factories,
      id,
      view,
      task,
      subscribed,
      up: view !== undefined && upOf(view.phase),
      idle: view?.phase === 'idle',
      said,
      asking: asks.length > 0,
      closing,
      answers,
      stoppedMarked: seen !== null,
      outdated: outdatedOf(record, yield* tried(() => builtinDefinition())),
      facts,
      state: nemiaStateOf(facts, task, subscribed),
    };
  });
