/**
 * The runners of the run's verbs that act on one run as it stands, or wait on the feed: `nemia cancel`, `nemia hold` (its lift, `--off`,
 * the Run's `unhold`), `nemia route`, `nemia refresh` and `nemia wait`. Each asks its endpoint in the run's namespace (`namespaceOfRun`)
 * and prints the lines the old path printed, from what the api answers.
 */
import {
  type Args,
  CANCEL_WORDS,
  CHECK_UNBLOCKS,
  isConditionReason,
  DEFAULT_NAMESPACE,
  DRY_RUN_ALL,
  type Run,
  type RunConditionWritten,
  type RunDutyWritten,
  type Event,
  type FeedWait,
  HOLD_WORDS,
  RELEASE_WORDS,
  RESEND_WORDS,
  REFRESH_WORDS,
  ROUTE_WORDS,
  type RunCancelled,
  type RunHeld,
  type RunReleased,
  type RunResent,
  type RunRefreshed,
  type RunRouted,
  remediesTyped,
  WAIT_WORDS,
  wholeOf,
} from 'objects';
import { asked } from '../../objects.ts';
import { factoryLine, workflowNamed } from '../inbox/card-lines.ts';
import { listArg, namespaceOfRun, said, selectorQuery, switchArg, textArg } from '../requests.ts';

/**
 * The run a line names first, under `runId`: the parser fills it, its spec requiring it.
 * @param args The words parsed against the command's words, whose `runId` names the run.
 */
export const runOf = (args: Args) => textArg(args, 'runId') ?? '';

/** What `nemia cancel` prints of what it did: that it stopped what was in flight, or why there was nothing to. */
export const cancelLines = ({ id, plan }: RunCancelled) => {
  if (plan.kind === 'finished') return [`${id}  already ${plan.status} — nothing to stop`];
  const head = plan.kind === 'already-cancelled' ? `${id}  already cancelled at ${plan.at}` : `${id}  cancelled`;
  const parts = plan.kind === 'cancel' ? (plan.parts ?? []) : [];
  const going = parts.length ? [`   its parts keep running: ${parts.join(', ')}  (call one off: nemia cancel ${parts[0]})`] : [];
  if (plan.stop.length)
    return [head, `   asked to stop: ${plan.stop.map((s) => s.name).join(', ')}  (the engine stops it on its next tick)`, ...going];
  return plan.kind === 'cancel' ? [head, `   nothing was in flight — no further steps will be filed`, ...going] : [head];
};

/**
 * `nemia cancel <runId>`: what the run has in flight asked to stop, and nothing more filed.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function cancel(args: Args) {
  const name = runOf(args);
  const namespace = await namespaceOfRun(CANCEL_WORDS.name, name);
  said(cancelLines(await asked(CANCEL_WORDS.name, (c) => c.runs.cancel({ params: { namespace, name } }))));
  return 0;
}

/**
 * What `nemia resend` prints of the run sent on: the card filed and where it goes, the run it is handed, and the run cancelled or why not.
 * @param sent What the api answers of the run sent on.
 */
const resentLines = (sent: RunResent) => {
  const { card, from } = sent;
  const name = card.metadata.name;
  const goes =
    card.spec.workflow === undefined
      ? `naming no workflow, for its factory's card triggers: where none selects it, queue it with nemia inbox queue ${name} --workflow <name>`
      : `queued at ${card.spec.queued ?? ''} on ${card.spec.workflow}: the tick starts it once its turn comes and a run slot is free`;
  const run = sent.cancelled
    ? [`${from.run}  cancelled: it waited on you, and the card sent on takes its place`]
    : sent.cancelLeft
      ? [`${from.run}  not cancelled: ${sent.cancelLeft}`]
      : [];
  return [`${name}  filed from run ${from.run}${factoryLine(card)}`, `${name}  ${goes}`, ...run];
};

/**
 * `nemia resend <runId> [--workflow <name>]`: a run no card started sent on as a card of its own, `<run>-resent`.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function resend(args: Args) {
  const name = runOf(args);
  const workflow = workflowNamed(textArg(args, 'workflow'), RESEND_WORDS.name, `nemia resend ${name}`);
  const namespace = await namespaceOfRun(RESEND_WORDS.name, name);
  const payload = workflow === undefined ? {} : { workflow };
  said(resentLines(await asked(RESEND_WORDS.name, (c) => c.runs.resend({ params: { namespace, name }, payload }))));
  return 0;
}

/**
 * Runs named in a sentence: `a`, `a and b`, `a, b and c`.
 * @param ids The names, in the order said.
 */
export const runList = (ids: readonly string[]) => (ids.length > 1 ? `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}` : (ids[0] ?? ''));

/**
 * What a hold waits on, each as a sentence names it: a run by its id, a card said to be one.
 * @param runs The ids of the runs it waits on.
 * @param cards The names of the cards it waits on.
 */
export const awaitedNames = (runs: readonly string[], cards: readonly string[] = []) => [...runs, ...cards.map((c) => `card ${c}`)];

/** A hold as `nemia hold` says it: the runs it waits on to succeed, or a person's lift, and why and by whom where it says. */
const holdWords = ({ until, cards, why, by }: RunHeld['hold']) => {
  const parts = [...(why ? [`why: ${why}`] : []), ...(by ? [`by ${by}`] : [])];
  const words = parts.length ? ` (${parts.join('; ')})` : '';
  const awaited = awaitedNames(until, cards);
  return awaited.length
    ? `held until ${runList(awaited)} ${awaited.length === 1 ? 'succeeds' : 'succeed'}${words}`
    : `held until a person lifts it${words}`;
};

/** What `nemia hold` prints of a hold put or lifted. */
export const holdLines = ({ id, lifted, hold }: RunHeld) => [
  lifted
    ? `${id}  hold lifted — the next tick goes on, and what its steps ask is asked`
    : `${id}  ${holdWords(hold)} — nothing more of it is filed, and nothing is asked of you, until then; ${awaitedNames(hold.until, hold.cards).length ? 'the next tick lifts the hold' : `no tick lifts it: nemia hold ${id} --off`}`,
];

/**
 * `nemia hold <runId> [--until <runId> ...] [--why] [--by]`, or `--off`: the hold put (`runs.hold`), or lifted (`runs.unhold`).
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function hold(args: Args) {
  const name = runOf(args);
  const namespace = await namespaceOfRun(HOLD_WORDS.name, name);
  const why = textArg(args, 'why');
  const by = textArg(args, 'by');
  const until = listArg(args, 'until');
  const payload = {
    ...(until.length ? { until } : {}),
    ...(why !== undefined ? { why } : {}),
    ...(by !== undefined ? { by } : {}),
  };
  const held = await asked(HOLD_WORDS.name, (c) =>
    switchArg(args, 'off') ? c.runs.unhold({ params: { namespace, name } }) : c.runs.hold({ params: { namespace, name }, payload }),
  );
  said(holdLines(held));
  return 0;
}

/** What `nemia release` prints of the release written. */
const releaseLines = ({ id, released }: RunReleased) => [
  `${id}  waiters released at ${released.at} — every run that waits on it goes on at the next tick, whatever became of it`,
];

/**
 * `nemia release <runId>`: let go every run that waits on this one (`runs.release`).
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function release(args: Args) {
  const name = runOf(args);
  const namespace = await namespaceOfRun(RELEASE_WORDS.name, name);
  said(releaseLines(await asked(RELEASE_WORDS.name, (c) => c.runs.release({ params: { namespace, name } }))));
  return 0;
}

/**
 * What `nemia route` prints of the route written.
 * @param runId The run's id.
 */
export const routeLines = ({ step, try: n, route, file }: RunRouted, runId: string) => [
  `${runId}  routed: try ${n} of ${step} takes ${route} — the next tick files what its routes start`,
  `   ${file}`,
];

/**
 * `nemia route <runId> <condition> <route>`: a person's route for the condition's try.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function route(args: Args) {
  const name = runOf(args);
  const step = textArg(args, 'step') ?? '';
  const namespace = await namespaceOfRun(ROUTE_WORDS.name, name);
  const routed = await asked(ROUTE_WORDS.name, (c) =>
    c.runs.route({ params: { namespace, name, step }, payload: { route: textArg(args, 'route') ?? '' } }),
  );
  said(routeLines(routed, name));
  return 0;
}

/** The state a condition is in and what it is about, each as it follows the status; empty where its writer gave none. */
const saidOf = ({ reason, subject }: RunConditionWritten['condition']) =>
  `${reason === null ? '' : ` (${reason})`}${subject === null ? '' : ` ${subject}`}`;

/**
 * What `nemia condition` prints of the condition written.
 * @param runId The run's id.
 * @param step The step's name.
 * @param byHand Whether it is a thing to do the step asks of a person, which no check waits on.
 */
export const conditionLines = ({ condition: c }: RunConditionWritten, runId: string, step: string, byHand: boolean) =>
  byHand
    ? [
        c.status === 'True'
          ? `${runId}  ${step} ${c.name}: done, for try ${c.try} — nemia condition ${runId} ${step} ${c.name} --status Unknown opens it again`
          : `${runId}  ${step} ${c.name}: open, for try ${c.try} — nemia condition ${runId} ${step} ${c.name} --status True says it is done`,
      ]
    : [
        `${runId}  ${step} ${c.name}: ${c.status ?? 'not written'}${saidOf(c)} for try ${c.try}${c.message ? ` — ${c.message}` : ''}`,
        ...(c.link === null ? [] : [`   ${c.link}`]),
        ...(c.remedies ?? []).map(({ name }, i) => `   ${name}${i === 0 ? '  (recommended)' : ''}`),
        `   the next tick ${c.status === 'True' ? `goes on past ${step}'s check` : c.status === 'False' ? `refuses ${step}'s check, as a failed check is` : `leaves ${step} waiting`}`,
      ];

/** The status, the words and the reason a line writes, whichever form it takes. */
const writtenIn = (args: Args) => {
  const typed = textArg(args, 'status');
  const status = typed === 'True' ? 'True' : typed === 'False' ? 'False' : 'Unknown';
  const said = textArg(args, 'reason');
  const reason = said !== undefined && isConditionReason(said) ? { reason: said } : {};
  return { status, message: textArg(args, 'message') ?? '', ...reason } as const;
};

/**
 * What `nemia condition <runId> <duty>` prints of a duty answered: where it stands, for which asking, and what comes of it.
 * @param runId The run's id.
 */
export const dutyLines = ({ duty }: RunDutyWritten, runId: string) => [
  `${runId}  ${duty.name}: ${duty.state} for try ${duty.try}`,
  duty.state === 'done'
    ? `   nothing of the run's ${duty.phase} waits for it any more`
    : `   it is not done: nemia condition ${runId} ${duty.name} --status True says it is`,
];

/** The duty `duty` of `run` answered, for the asking it is on, or the one `--try` names (the api refuses any other). */
const dutyAnswered = async (args: Args, run: Run, duty: string) => {
  const { name, namespace = DEFAULT_NAMESPACE } = run.metadata;
  const given = textArg(args, 'try');
  const found = [...run.status.setup, ...(run.status.teardown?.duties ?? [])].find((d) => d.name === duty);
  const tried = given === undefined ? (found?.asked?.try ?? 1) : Number(given);
  const written = await asked('condition', (c) =>
    c.runs.duty({ params: { namespace, name, condition: duty }, payload: { ...writtenIn(args), try: tried } }),
  );
  said(dutyLines(written, name));
  return 0;
};

/**
 * `nemia condition <runId> [<step>] <name> --status …`: the condition written for the try the step is on, or the one `--try` names (the
 * api refuses any other); with no step, the run's duty of that name answered (`dutyAnswered`).
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function condition(args: Args) {
  const name = runOf(args);
  const step = textArg(args, 'step') ?? '';
  const run = wholeOf(await asked('condition', (c) => c.runs.show({ params: { name }, query: {} })));
  const named = textArg(args, 'condition');
  if (named === undefined) return await dutyAnswered(args, run, step);
  const namespace = run.metadata.namespace ?? DEFAULT_NAMESPACE;
  const given = textArg(args, 'try');
  const tried = given === undefined ? (run.status.steps.find((s) => s.name === step)?.current?.try ?? 1) : Number(given);
  const unblock = CHECK_UNBLOCKS.find((u) => u === textArg(args, 'unblock'));
  const remedies = remediesTyped(textArg(args, 'remedies') ?? '');
  const [subject, link] = [textArg(args, 'subject'), textArg(args, 'link')];
  const written = await asked('condition', (c) =>
    c.runs.condition({
      params: { namespace, name, step, condition: named },
      payload: {
        ...writtenIn(args),
        try: tried,
        ...(subject === undefined ? {} : { subject }),
        ...(link === undefined ? {} : { link }),
        ...(unblock === undefined ? {} : { unblock }),
        ...(remedies === undefined ? {} : { remedies }),
      },
    }),
  );
  const byHand = run.status.steps.find((s) => s.name === step)?.stepAsks?.some((a) => a.kind === 'do' && a.name === named) ?? false;
  said(conditionLines(written, name, step, byHand));
  return 0;
}

/** A kind the run was behind on, as `nemia refresh` says it: its name, the revision it ran on and the one now. */
const driftWords = (d: NonNullable<RunRefreshed['drift']>[number]) =>
  `${d.kind} ${d.name}: ${d.step ? `${d.step} ran on rev ${d.pinned}` : `rev ${d.pinned}`}, now ${d.now}`;

/**
 * What `nemia refresh` prints: the new revisions asked for and the kinds it was behind on, or, with `--base`, the merge it asked, or
 * with `--off` too the merge taken back.
 * @param runId The run's id.
 * @param base Whether `--base` was typed: the merge of the base asked rather than the new revisions.
 */
export const refreshLines = (
  { drift, said: merged, file, step, target, round, takenBack, stray }: RunRefreshed,
  runId: string,
  base: boolean,
) =>
  base && takenBack
    ? [
        `${runId}  taken back: ${stray ? `a record at the merge of the base into ${target ?? ''}'s work that read as no ask, set aside as it was` : `the merge of the base into ${target ?? ''}'s work${round !== undefined ? `, asked on round ${round}` : ''}`}, at ${takenBack.at} — nothing is filed for it; to ask again: nemia refresh ${runId} ${step ?? ''} --base`,
        `   ${file ?? ''}`,
      ]
    : base
      ? [`${runId}  ${merged ?? ''}`, `   ${file ?? ''}`]
      : [
          `${runId}  asked: the new revisions — the next tick takes them, and every filing after it is on them`,
          ...(drift ?? []).map((d) => `   ${driftWords(d)}`),
        ];

/**
 * `nemia refresh <runId> [<step>] [--base [--message <text>] [--off]]`: the run pinned to the new revisions, or its loop sent to
 * merge its base, with what to fix there, or that merge taken back.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function refresh(args: Args) {
  const name = runOf(args);
  const base = switchArg(args, 'base');
  const step = textArg(args, 'step');
  const namespace = await namespaceOfRun(REFRESH_WORDS.name, name);
  const off = switchArg(args, 'off');
  const message = textArg(args, 'message');
  const payload = {
    ...(base ? { base } : {}),
    ...(off ? { off } : {}),
    ...(message !== undefined ? { message } : {}),
    ...(step !== undefined ? { step } : {}),
  };
  said(refreshLines(await asked(REFRESH_WORDS.name, (c) => c.runs.refresh({ params: { namespace, name }, payload })), name, base));
  return 0;
}

/** A line of the feed as `nemia wait` prints it: its time, what it is about — a run and its step — and what it says. */
const eventLine = ({ metadata, involved, message }: Event) => {
  const at = (metadata.creationTimestamp ?? '').slice(11, 19);
  const [run, step] = involved.name.split('/');
  const about = involved.kind === 'Run' || involved.kind === 'Step' ? `${run ?? ''}  ${step ?? '—'}` : `${involved.name}  —`;
  return `${at}  ${about}  ${message}`;
};

/** How long `nemia wait` gives the api to answer: the longest a wait waits (270 s), and half a minute more for the answer. */
const WAIT_BOUND_MS = 300_000;

/**
 * What `nemia wait` prints: each line it took, then the cursor to wait again from; for a cursor that expired, why, and the feed's
 * end to wait again from.
 */
export const waitLines = ({ ended, lines, cursor }: FeedWait) => [
  ...(ended === 'expired'
    ? [
        "the cursor given is older than the lines the feed keeps, or of a feed that is gone (the store was rebuilt): the lines written since are not told. Wait again from the cursor below, the feed's end",
      ]
    : []),
  ...lines.map(eventLine),
  `cursor: ${cursor}`,
];

/**
 * `nemia wait [-l <key>=<value>]... [--from <cursor>] [--for <duration>] [--dry-run]`: the feed's next lines `-l` takes, and the cursor
 * after; under `--dry-run` the wait is checked alone, and the cursor it would start from printed at once.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function wait(args: Args) {
  const from = textArg(args, 'from');
  const bound = textArg(args, 'for');
  const query = {
    ...selectorQuery(args),
    ...(from !== undefined ? { from } : {}),
    ...(bound !== undefined ? { for: bound } : {}),
    ...(args.dryRun === DRY_RUN_ALL ? ({ dryRun: DRY_RUN_ALL } as const) : {}),
  };
  said(waitLines(await asked(WAIT_WORDS.name, (c) => c.server.wait({ query }), process.env, WAIT_BOUND_MS)));
  return 0;
}
