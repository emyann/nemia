/**
 * The keeper of Nemia: each beat, the bindings that name her read again (`bindingsNaming`), the keeper's record of her session
 * (`session.json`: her tasks and
 * the marks of her current one), her current task read off the engine, her subscription and her chat off the store, and what is
 * owed done (`nemiaDue`). Two roles on one session. **Conversation**: a word of the person's in her chat files her where no task of hers is
 * open, bound or not, as a new task continuing her last session (`resumeFrom`), after her harness's trust is given to her own folder where
 * it is not (`trustHer`), why where that write is refused recorded for the person (`writeUntrusted`); with no binding naming her, once
 * her session has
 * been idle `restAfter` since the last word said to her (`quietOf`), she is put to rest: the record marked, then her task stopped.
 * **Operating**: while some binding names her she is filed and kept, subscribed with her scope (`NEMIA_AGENT`), and never rests;
 * once none does, her subscription is dropped and the conversation goes on until it is quiet. While the keeper speaks to her session, the
 * person's custom words are said to it (`sayCustom`) once they are not those she was last filed or told with (`customChanged`), and, while
 * it is live, the person's chat words (`sayOutbox`), the questions it holds open written down (`recordAsks`) and the person's answers
 * carried (`answersDue`), the rules of each prompt they answered Always allow kept first (`keepAllows`). A task that ended with no rest of
 * the keeper's is marked so, and filed again only on a word of the person's after the mark. A session filed with another definition than
 * the one built into the store (her plugin folder, `builtinDefinition`) is rolled once nothing waits on it: ended as a rest ends it, and
 * filed again, where she is wanted, continuing her conversation. Level-triggered: it carries nothing between beats, so a restart owes what
 * the store and the engine say.
 *
 * A verb: it reaches the runtime through the client (`EngineService`), run by the Nemia controller (`controller/nemia.verb.ts`, which
 * `up` starts), and her subscription through the Subscription door (`SubscriptionDoor`) and the person's custom words for her through
 * the Agent door (`AgentDoor`), each at the store root `up` is given. It is the one writer of her session, and asks her machine
 * (`nemiaMove`) before each act it does.
 */
import { listedAt } from '../factory/door/factories.store.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { StoreRoot } from '../config/root.store.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Duration, Effect, Exit, Metric } from 'effect';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { ownOf } from '../tick/told.verb.ts';
import { factoryMounts } from '../factory/factory.ts';
import { FeedDoor } from '../feed/feed.store.ts';
import { feedCursorText } from '../feed/index.ts';
import { emitStoreLines } from '../feed/feed.verb.ts';
import { unkeptLine } from '../feed/index.ts';
import { SubscriptionDoor } from '../subscription/subscription.store.ts';
import { SubscriptionName } from '../feed/feed.model.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { AgentName } from '../agents/agents.model.ts';
import { Conflict, type Refusal } from '../refusal/refusal.ts';
import { herState, latest } from './her-state.verb.ts';
import { EngineService, asked, folderTrust, over, tried, trustFolder, type Engine } from '../runtime-client.ts';
import { PERMISSION_ALWAYS, fileableRule } from 'agent-runtime/vocabulary';
import { readChat } from '../chat/chat.store.ts';
import type { Ask, AskAnswer } from '../chat/index.ts';
import { answersDue, sayOutbox, recordAsks } from '../chat/say.verb.ts';
import {
  allowsFile,
  composePrompt,
  filedPrompt,
  herTasks,
  madeMemory,
  nemiaChat,
  nemiaDir,
  ownBin,
  readAllows,
  readNemia,
  readSession,
  readTold,
  readUnkept,
  SHIPPED_NEMIA,
  storeDenies,
  writeAllows,
  writePrompt,
  writeSession,
  writeTold,
  writeUnkept,
  writeUntrusted,
  builtinDefinition,
  herSkills,
} from './nemia.store.ts';
import { nemiaFence, widened } from '../admission/index.ts';
import { TABLE } from '../command/commands.verb.ts';
import { CLI_VERBS } from '../command/command.ts';
import { SESSION_SECRET, SESSION_TOKEN, mountOf } from '../filed/filed.ts';
import { TokenDoor } from '../token/token.store.ts';
import {
  allowsKept,
  NEMIA_DIGEST_EVERY,
  NEMIA_AGENT,
  NEMIA_REST_AFTER,
  NEMIA_SUBSCRIPTION,
  NEMIA_SELECTORS,
  customChanged,
  nemiaDue,
  nemiaMove,
  nemiaPrompt,
  nemiaSettings,
  nemiaTaskId,
  quietOf,
  toldCustom,
  folderUnmade,
  trustRefused,
  type NemiaAct,
  type NemiaSession,
} from './nemia.ts';

/** What the keeper did, each act counted once done. */
const NEMIA_ACTS = Metric.counter('nemia.acts', {
  description:
    "the keeper's acts on Nemia's session: her folder trusted, filed, subscribed, put to rest, rolled onto a new definition, dropped, marked, her custom words said, the outbox said",
});

/**
 * How often the keeper reads her bindings, her task and her subscription again (`every`), and how long the conversation is quiet before
 * she rests with no binding naming her (`restAfter`).
 */
export type KeepOptions = { every: Duration.Input; restAfter: Duration.Input };

/** The keeper's pace and her rest when it is given none. */
export const KEEP_DEFAULTS: KeepOptions = { every: '5 seconds', restAfter: NEMIA_REST_AFTER };

/**
 * Her priority among the tasks waiting for a slot: above every step and above a person's turn (`ASKED_PRIORITY`), so the person's agent
 * is never queued behind the work, and takes the room kept for a person's turn while she works. Exported only for the test that holds
 * that order.
 */
export const NEMIA_PRIORITY = 1_000_000;

/**
 * What her session is told first, once filed: what she does while the person writes to her, and, while a binding names her
 * (`operating`), that the feed is said to her; and that she reads the quota with `nemia daemon --include quota`, a verb of her fence,
 * which sends her
 * session token as every `nemia` she runs does.
 */
const nemiaBrief = (operating: boolean) =>
  [
    'You are on. Read your memory, then answer what the person wrote in your chat, if anything; then wait for their next words.',
    ...(operating ? ['The feed is said to you when it needs the person.'] : []),
    "At auto, `nemia policy nemia` lists the answers the person's confirmed rules let you give unasked; propose rules from their custom",
    'instruction with `nemia policy propose nemia --file -`.',
    'The quota and its pace: `nemia daemon --include quota`.',
  ].join(' ');

/**
 * Each factory's folders, read-only: what she reads of the work and never writes, as the runtime takes a mount (`mountOf`), with no
 * volume's switch. A factory that does not read is left out. A mounted folder brings its files, not its skills: her session is listed
 * her plugin's alone (`herSkills`).
 */
const factoryFolders = (listing: readonly FactoryListing[]) => {
  const volumes = listing.flatMap((f) => ('volumes' in f ? f.volumes : []));
  return factoryMounts({ volumes }, undefined).map(mountOf);
};

/**
 * Her task as the engine is asked to file it under `id`: long-lived (`restartPolicy: 'Always'`), on the Agent SDK, bridged, in her
 * folder, which the system gives her read-only but for her memory, made first (`madeMemory`), so no program she starts writes what the
 * daemon trusts beside it; by her definition; with her fence derived from the command table and the verbs the api serves beside it
 * (`nemiaFence`, `CLI_VERBS`), less each prompt the person allowed by its own rule (`widened`, `readAllows`), the rules they allowed among
 * those she runs unasked, the store's denies (`storeDenies`) and
 * the daemon's own bin first on her path (`ownBin`) in the harness's settings, and her admission (`nemia admit`, with
 * her rules for auto) asked before each of her shell calls. A rule allowed while she runs holds for that session by its harness, and from
 * here once she is filed again. Her
 * instruction is composed with the person's custom words for her, `custom` (`herCustom`), and her session token, minted as she is
 * filed (`herToken`), is named as the secret the engine gives her as `SESSION_TOKEN`. A task that continues her last session
 * (`resumeFrom`) starts with her
 * memory of the conversation. Her session is listed her plugin's skills alone (`enabledSkills`, `herSkills`), none of a mounted folder's.
 * @param id The id her task is filed under.
 * @param custom The person's custom words for her, or undefined where there are none.
 * @param home The store's root folder.
 * @param listing The store's factories, as the Factory door lists them, whose folders she reads.
 * @param resumeFrom The session of her last task to continue, or undefined to start cold.
 * @param operating Whether a binding names her, so her brief says the feed is said to her.
 */
export function nemiaSpec(
  id: string,
  custom: string | undefined,
  home: string,
  listing: readonly FactoryListing[],
  resumeFrom?: string,
  operating = true,
) {
  const step = readNemia();
  const prompt = composePrompt(home, step.body, custom);
  const memory = madeMemory(home);
  const allows = readAllows(home);
  const fence = widened(nemiaFence([...TABLE, ...CLI_VERBS]), allows);
  const bin = ownBin();
  const settings = nemiaSettings({ ask: fence.ask, deny: [...fence.deny, ...storeDenies(home)] }, bin, process.env.PATH ?? '');
  return {
    id,
    brief: nemiaBrief(operating),
    cwd: nemiaDir(home),
    ...(resumeFrom === undefined ? {} : { resumeFrom }),
    harness: step.harness ?? DEFAULT_HARNESS,
    restartPolicy: 'Always',
    priority: NEMIA_PRIORITY,
    config: {
      ...(step.model === undefined ? {} : { model: step.model }),
      permissionMode: step.permissionMode,
      mayAsk: true,
      ...(step.disallowedTools === undefined ? {} : { disallowedTools: step.disallowedTools }),
      allowedTools: [...(step.allowedTools ?? []), ...fence.allow, `Edit(/${memory}/**)`, ...allows],
      callAdmission: {
        command: [bin === undefined ? 'nemia' : path.join(bin, 'nemia'), 'admit', '--auto', 'nemia'],
        tools: ['Bash'],
      },
      mounts: [
        ...factoryFolders(listing),
        { path: nemiaDir(home), readOnly: true, backendOnly: true as const },
        { path: memory, readOnly: false, backendOnly: true as const },
      ],
      enabledSkills: herSkills(),
      secretEnv: { [SESSION_TOKEN]: SESSION_SECRET },
      ...ownOf(
        { harness: step.harness, remote: true },
        { appendSystemPromptFile: prompt, pluginDir: [SHIPPED_NEMIA], settings },
        () => undefined,
      ),
    },
  } satisfies Parameters<Engine['file']>[0];
}

/** Her name, as the Agent door takes it. */
const NEMIA = AgentName.read('nemia');

/**
 * The person's custom words for her, as the Agent door reads them with no place checked (she is the store's own agent, whom no place
 * names), or undefined where there are none.
 */
const herCustom = Effect.fnUntraced(function* () {
  return yield* (yield* AgentDoor).custom.read(NEMIA);
});

/**
 * Her session token for her task `id`, minted through the token door at the store's root the keeper is given: in no factory, since she
 * works in every one, and no run's; live while `id` is filed and unsettled (`liveSession`).
 */
const herToken = (id: string) =>
  Effect.flatMap(TokenDoor, (door) =>
    door.tokens.mint({
      agent: 'nemia',
      holds: 'agent',
      asks: true,
      factory: null,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task: id,
    }),
  );

/**
 * The session of her latest filed task before `id` among `tasks`, which a new task continues, or undefined where none of them holds one.
 */
const lastSession = (e: Engine, tasks: readonly string[], id: string) =>
  Effect.gen(function* () {
    const at = tasks.indexOf(id);
    for (const task of tasks.slice(0, at < 0 ? tasks.length : at).reverse()) {
      const view = yield* asked('view', e.view(task));
      if (view.state.filedAt && view.sessionId !== null) return view.sessionId;
    }
    return undefined;
  });

/** An answer as `allowsKept` takes it: whether it is `ask`'s Always allow, and those of its rules a session can be filed with. */
const answeredOf = (ask: Ask | undefined, answer: AskAnswer) => ({
  always: ask?.permission?.always === true && answer.answers[ask.questions[0]?.question ?? ''] === PERMISSION_ALWAYS,
  saves: (ask?.permission?.saves ?? []).filter(fileableRule),
});

/**
 * The rules of each prompt the person answered Always allow kept (`writeAllows`), off the answers of her chat no mark says were carried,
 * each joined to its ask: before they are carried, so a beat cut between the two keeps them at the next, and never again once they are,
 * so a rule a person took out of the file stays out. A file of theirs that did not read is moved aside, not written over, and warned of.
 */
const keepAllows = (home: string) =>
  readChat(nemiaChat(home)).pipe(
    Effect.flatMap((chat) =>
      tried(() => {
        const carried = new Set(chat.done.map((mark) => mark.id));
        const asks = new Map(chat.asks.map((ask) => [ask.id, ask]));
        const kept = readAllows(home);
        const now = chat.answers
          .filter((answer) => !carried.has(answer.id))
          .reduce<readonly string[]>((rules, answer) => allowsKept(rules, answeredOf(asks.get(answer.id), answer)), kept);
        return now.length > kept.length ? writeAllows(home, now) : undefined;
      }),
    ),
    Effect.tap((aside) =>
      aside === undefined
        ? Effect.void
        : Effect.logWarning(
            `Nemia's kept rules did not read as JSON, so the file was moved to ${aside} and only the rules allowed since are kept: copy the rules you still want from it into ${allowsFile(home)}, and delete it.`,
          ),
    ),
  );

/**
 * A task of hers filed: under the record's last task where it is not filed yet, else under a new id named for `now` and appended to the
 * record first, its marks cleared, so a filing that fails is filed again under the same id; continuing the session of her task before it
 * (`resumeFrom`); with the rules of a prompt the person answered while none was open kept first (`keepAllows`). Warned of where no nemia of
 * the daemon's is first on her path.
 */
const fileHer = (e: Engine, beat: Beat) =>
  Effect.gen(function* () {
    if (ownBin() === undefined)
      yield* Effect.logWarning(`Nemia is filed with no nemia of the daemon's first on her path: none links ${SHIPPED_NEMIA}/../bin.`);
    const home = beat.home;
    const tasks = herTasks(home);
    const last = tasks.at(-1);
    const minted = (n: number) => (n === 0 ? nemiaTaskId(beat.at) : `${nemiaTaskId(beat.at)}-${n}`);
    let fresh = 0;
    while (tasks.includes(minted(fresh))) fresh++;
    const id = last !== undefined && !beat.filed ? last : minted(fresh);
    const listed = id === last ? tasks : [...tasks, id];
    writeSession(home, { tasks: listed, definition: builtinDefinition() });
    const resumeFrom = yield* lastSession(e, listed, id);
    const custom = yield* herCustom();
    yield* herToken(id);
    yield* keepAllows(home);
    const listing = yield* listedAt(home);
    const spec = yield* tried(() => nemiaSpec(id, custom, home, listing, resumeFrom, beat.bound));
    yield* asked('file', e.file(spec));
  });

/** The keeper's record of her session with `marks` laid over it, written whole. */
const marked = (home: string, marks: Omit<NemiaSession, 'tasks'>) =>
  Effect.sync(() => writeSession(home, { ...(readSession(home) ?? { tasks: herTasks(home) }), ...marks }));

/**
 * Her open task `id` told the person's custom words as they read now (`toldCustom`), and only once the runtime took them, her instruction
 * written with them, so an attempt it starts again reads them too, and the words recorded as told: words she was not told are never
 * written as hers.
 */
const sayCustom = (e: Engine, { id }: Beat) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const custom = yield* herCustom();
    yield* asked('say', e.say(id, toldCustom(custom)));
    writePrompt(home, nemiaPrompt(readNemia().body, custom));
    writeTold(home, custom);
  });

/**
 * What an act reads of its beat: the store, her current task's id (empty where she has none), whether it is filed, whether a factory is
 * bound by some binding, and the beat's moment as an ISO time.
 */
type Beat = { home: string; id: string; filed: boolean; bound: boolean; at: string };

/** Her open task put to rest or rolled: the record marked before it is stopped, so a stop it asked is never read as one from outside. */
const restHer = (e: Engine, beat: Beat) =>
  marked(beat.home, { rested: beat.at }).pipe(
    Effect.andThen(asked('stop', e.stop(beat.id).pipe(Effect.catchTag('StopRefused', () => Effect.void)))),
  );

/**
 * Each act the keeper owes on her current task, but the trust of her folder (`trustHer`): a stop or a drop already done by another is no
 * failure, and a rest or a roll marks the record before her task is stopped, so a stop it asked is never read as one from outside.
 */
const ACTS: Record<Exclude<NemiaAct, 'trust'>, (e: Engine, beat: Beat) => Effect.Effect<void, Refusal, StoreRoot>> = {
  file: fileHer,
  rest: restHer,
  roll: restHer,
  markIdle: (_e, beat) => marked(beat.home, { idleSince: beat.at }),
  markStopped: (_e, beat) => marked(beat.home, { stoppedSeen: beat.at }),
  subscribe: (_e, { id }) =>
    Effect.gen(function* () {
      yield* (yield* SubscriptionDoor).subscriptions.put(HERS, {
        task: id,
        selectors: [...NEMIA_SELECTORS],
        digestEvery: NEMIA_DIGEST_EVERY,
        from: feedCursorText(yield* (yield* FeedDoor).lines.end()),
        scope: { agent: NEMIA_AGENT },
      });
    }),
  drop: () =>
    Effect.gen(function* () {
      const door = yield* SubscriptionDoor;
      if ((yield* door.subscriptions.list()).listed.some((s) => s.name === NEMIA_SUBSCRIPTION)) yield* door.subscriptions.drop(HERS);
    }),
  sayCustom,
  sayOutbox: (e, { home, id }) => sayOutbox(id, nemiaChat(home)).pipe(over(e), Effect.asVoid),
  record: (e, { home, id }) => recordAsks(id, nemiaChat(home)).pipe(over(e), Effect.asVoid),
  answer: (e, { home, id }) => keepAllows(home).pipe(Effect.andThen(answersDue(id, nemiaChat(home)).pipe(over(e))), Effect.asVoid),
};

/** One act owed on her current task, counted once done. */
const act = (e: Engine, beat: Beat, owed: Exclude<NemiaAct, 'trust'>) =>
  ACTS[owed](e, beat).pipe(Effect.andThen(Metric.update(NEMIA_ACTS, 1)));

/** The words of what the write of her folder's trust threw. */
const threwWords = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Her folder made, where it is not yet, and her harness's trust given to it (`trustFolder`), which is safe since the folder is Nemia's
 * own: the store makes it, and her session writes only her memory there. Why it is not given, where making the folder threw
 * (`folderUnmade`) or the write left it so or threw (`trustRefused`), recorded for the person (`writeUntrusted`), and the record taken away
 * once it is. Answers whether her folder is trusted now, counted where so.
 */
const trustHer = (home: string) =>
  Effect.gen(function* () {
    const dir = nemiaDir(home);
    const refused = (() => {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch (err) {
        return folderUnmade(dir, threwWords(err));
      }
      try {
        const given = trustFolder(DEFAULT_HARNESS, dir);
        return given === undefined || given.trusted ? undefined : trustRefused(given);
      } catch (err) {
        const asked = folderTrust(DEFAULT_HARNESS, dir);
        return trustRefused(
          { ...(asked ?? { harness: DEFAULT_HARNESS, folder: dir, file: '', never: null }), refused: null },
          threwWords(err),
        );
      }
    })();
    writeUntrusted(home, refused);
    if (refused === undefined) yield* Metric.update(NEMIA_ACTS, 1);
    return refused === undefined;
  });

/** Her subscription's name, as the Subscription door takes it. */
const HERS = SubscriptionName.read(NEMIA_SUBSCRIPTION);

/**
 * One beat: where she is, gathered once (`herState`: the bindings that name her, the keeper's record of her session, her current task,
 * her subscription,
 * her folder's trust and her chat, her state worked out of them) and the person's custom words read (words that do not read are
 * owed as changed, so their refusal is said by the act that tells her them, as the beat's failure once every other act owed is done:
 * none waits on it); whether the conversation is quiet enough for her to rest (`quietOf`, her idle mark against the latest word said or
 * answered to her, at least `restAfterMs` old on the wall clock); each act owed (`nemiaDue`) asked of her machine (`nemiaMove`) before
 * it is done, in order, the state each move lands on carried to the next act: an act her machine refuses is written nowhere and fails the
 * beat. Her folder is trusted by the keeper before she is filed where it is not (`trustHer`, the filing left undone where the trust was
 * refused), and the keeper's record of a refusal is taken away on a beat that owes no trust. Answers the acts done: those owed, but past
 * a trust refused.
 * @param restAfterMs How long the conversation is quiet before she rests with no binding naming her, in milliseconds.
 */
export const keepOnce = Effect.fn('keepOnce')(function* (
  restAfterMs: number = Duration.toMillis(Duration.fromInputUnsafe(NEMIA_REST_AFTER)),
) {
  const e = yield* EngineService;
  const now = Date.now();
  const her = yield* herState(e);
  const { home, record, task, subscribed, facts } = her;
  const lastSaid = latest([...her.said, ...her.answers.map((a) => a.at)]);
  const quiet = quietOf({ idleSince: latest([record?.idleSince]), lastSaid, now, restAfterMs });
  const keeping = {
    ...facts,
    stoppedMarked: her.stoppedMarked,
    idle: her.idle,
    idleMarked: quiet.marked,
    quiet: quiet.quiet,
    outdated: her.outdated,
    stale: yield* herCustom().pipe(
      Effect.map((custom) => customChanged(readTold(home), custom, filedPrompt(home))),
      Effect.orElseSucceed(() => true),
    ),
    up: her.up,
    asking: her.asking,
    closing: her.closing,
  };
  const owed = nemiaDue(keeping, task, subscribed);
  if (!owed.includes('trust')) writeUntrusted(home, undefined);
  const beat: Beat = { home, id: her.id ?? '', filed: task !== undefined, bound: facts.bound, at: new Date(now).toISOString() };
  const done: NemiaAct[] = [];
  let state = her.state;
  let refused: Effect.Error<ReturnType<typeof act>> | undefined;
  for (const one of owed) {
    const move = nemiaMove(state, one, facts.bound);
    if (move.kind === 'refused')
      return yield* Effect.fail(
        new Conflict({
          message: `her machine refuses ${one} while she is ${state}, so the keeper wrote nothing for it: what the keeper owes (nemiaDue) and her machine (nemiaMove) disagree, which is a defect to report with her record (session.json) and her task's state.`,
          details: { kind: 'Agent', name: 'nemia', causes: [{ reason: 'WrongState' }] },
        }),
      );
    if (one === 'trust' && !(yield* trustHer(home))) break;
    if (one === 'sayCustom') refused = yield* act(e, beat, one).pipe(Effect.as(undefined), Effect.catch(Effect.succeed));
    else if (one !== 'trust') yield* act(e, beat, one);
    if (move.kind === 'edge') state = move.to;
    if (one !== 'sayCustom' || refused === undefined) done.push(one);
  }
  if (refused !== undefined) return yield* Effect.fail(refused);
  return done;
});

/** The words of what failed a beat: its refusal's own message, else what was thrown. */
const failedWords = (cause: Cause.Cause<unknown>) => {
  const thrown = Cause.squash(cause);
  return thrown instanceof Error ? thrown.message : String(thrown);
};

/**
 * One beat (`keepOnce`) with its outcome recorded where the person and an agent look: a beat that fails writes the keeper's record of it
 * (`unkept.json`, the refusal's words and when its beats began to fail), and, where there was none, one line of the feed first
 * (`unkeptLine`), so a failing keeper says so once and not on every beat; the record's `since` is kept while the beats go on failing and
 * its words follow the latest refusal. A beat that keeps her removes the record. The record on disk is the only guard, never a flag held in
 * memory, so a restart in the middle of a failure writes no second line. A beat the daemon's stop interrupted is no failure. Fails with
 * the beat's own cause.
 * @param restAfterMs How long the conversation is quiet before she rests with no binding naming her, in milliseconds.
 */
export const keepBeat = Effect.fn('keepBeat')(function* (
  restAfterMs: number = Duration.toMillis(Duration.fromInputUnsafe(NEMIA_REST_AFTER)),
) {
  const home = yield* StoreRoot;
  const outcome = yield* Effect.exit(keepOnce(restAfterMs));
  if (Exit.isSuccess(outcome)) {
    yield* Effect.sync(() => writeUnkept(home, undefined));
    return outcome.value;
  }
  if (Cause.hasInterruptsOnly(outcome.cause)) return yield* Effect.failCause(outcome.cause);
  const message = failedWords(outcome.cause);
  const at = new Date().toISOString();
  const before = readUnkept(home);
  const said = before === undefined ? yield* emitStoreLines([unkeptLine(message, at)]).pipe(Effect.exit) : Exit.void;
  if (Exit.isSuccess(said)) writeUnkept(home, { message, since: before?.since ?? at });
  return yield* Effect.failCause(outcome.cause);
});
