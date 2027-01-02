/**
 * The runners of the run's verbs that answer a step: `nemia retry` (the Run's `retry`), `nemia approve` (`approve`) and `nemia say`
 * (`say`). A person's `--answer`s are resolved here against the questions the step's current try asks (`answers.ts`), `--budget
 * <step>=<amount>` read into the `budgets` the api takes, and who says the words is the caller the request is, by the token it presents,
 * which the api reads. Each prints the lines the old path printed, from what the api answers.
 */
import {
  APPROVE_WORDS,
  type Args,
  decidedTyped,
  decidedWords,
  declineTyped,
  dollarsOf,
  RETRY_WORDS,
  type RunApproved,
  type RunAsked,
  type RunRetry,
  type RunSaid,
  SAY_WORDS,
  wholeOf,
} from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { amountArg, listArg, namespaceOfRun, said, switchArg, textArg } from '../requests.ts';
import { awaitedNames, runList, runOf } from './act.ts';
import { answersOf } from './answers.ts';

/**
 * Dollars as the store prints them: two places, or three figures under a cent.
 * @param usd The amount, in dollars.
 */
const dollars = (usd: number) => `$${usd > 0 && usd < 0.01 ? Number(usd.toPrecision(3)) : usd.toFixed(2)}`;

/** A cap in dollars as a person wrote it: whole where it is whole. */
const budgetWord = (usd: number) => (Number.isInteger(usd) ? `$${usd}` : dollars(usd));

/**
 * The step `command` acts on: the one typed; else, for a run's only loop, the step that loops, read off the run's frozen steps; refused,
 * exit 2, naming the step to type, where the run has no loop or more than one.
 */
async function stepOf(command: string, args: Args, namespace: string, typed: string) {
  const step = textArg(args, 'step');
  if (step !== undefined) return step;
  const name = runOf(args);
  const run = wholeOf(await asked(command, (c) => c.runs.get({ params: { namespace, name }, query: {} })));
  const loops = run.spec.steps.filter((s) => s.loop !== null).map((s) => s.name);
  const only = loops.length === 1 ? loops[0] : undefined;
  if (only !== undefined) return only;
  throw new Refused(
    loops.length
      ? `${name} has ${loops.length} loops (${loops.join(', ')}): name the step — ${typed.replace('<step>', loops[0] ?? '<step>')}.`
      : `${name} has no loop to name for you: name the step — ${typed}.`,
  );
}

/** The way a retry was asked, as its line says it: `--model m`, else `--continue`, `--fresh` or `--recheck`. */
const modeWord = (mode: string, model: string | undefined) => (model !== undefined ? `--model ${model}` : `--${mode}`);

/** The questions an act left without an answer, named on one line; none where it left none. */
const unansweredLines = (titles: readonly string[] | undefined) =>
  titles?.length ? [`   not answered: ${titles.map((title) => JSON.stringify(title)).join(', ')}`] : [];

/**
 * What `nemia retry` printed of the ask it wrote: the round asked for, or the try, how, with what, and when it is filed.
 * @param typed What was typed: the run and step, whether a round was asked, the mode and model, the budget in dollars, the message, and
 * whether answers were given.
 */
export const retryLines = (
  { try: tryNo, file, stopFirst, step: looping, round: n, budget, decided, takenBack, stray, unanswered }: RunAsked,
  typed: {
    runId: string;
    step: string;
    round: boolean;
    mode: string;
    model?: string;
    budget?: number;
    message?: string;
    answered: boolean;
  },
) => {
  if (takenBack) {
    const what = typed.round ? `round ${n ?? ''} of ${looping ?? typed.step}'s loop` : `try ${tryNo ?? ''} of ${typed.step}`;
    const again = typed.round ? `nemia retry ${typed.runId} ${looping ?? typed.step} --round` : `nemia retry ${typed.runId} ${typed.step}`;
    const set = stray ? `a record at the ask of ${what} that read as no ask, set aside as it was` : `the ask of ${what}`;
    return [`${typed.runId}  taken back: ${set}, at ${takenBack.at} — nothing is filed for it; to ask again: ${again}`, `   ${file}`];
  }
  if (typed.round)
    return [
      `${typed.runId}  asked: round ${n ?? ''} of ${looping ?? typed.step}'s loop${budget !== undefined ? `, its cap raised to ${budgetWord(budget)}` : ''} — the next tick files it, once`,
      `   ${file}`,
    ];
  const how = `${modeWord(typed.mode, typed.model)}${typed.budget !== undefined ? `, --budget ${typed.budget}` : ''}`;
  const then = stopFirst
    ? 'its harness blocked its session: the next tick stops it, and files the try once it has stopped'
    : 'the next tick files it, once';
  const words = retryWords(typed);
  if (looping !== undefined)
    return [
      `${typed.runId}  sent back: the next tick files try ${tryNo ?? ''} of ${looping}${words}, then ${typed.step} again`,
      ...unansweredLines(unanswered),
      decidedLine(decided),
      `   ${file}`,
    ];
  return [
    `${typed.runId}  asked: try ${tryNo ?? ''} of ${typed.step} (${how})${words} — ${then}`,
    ...unansweredLines(unanswered),
    ...(typed.message !== undefined || typed.answered ? [decidedLine(decided)] : []),
    `   ${file}`,
  ];
};

/** That a retry carries answers, or words of the person's, said after what it filed. */
const retryWords = ({ answered, message }: { answered: boolean; message?: string }) =>
  answered ? ', with your answers' : message !== undefined ? ', with your answer' : '';

/** Whose decision the answer was, where a flag says it, as the api takes it. */
const decidedGiven = (args: Args) => {
  const decided = decidedTyped(args);
  return decided === undefined ? {} : { decided };
};

/** Whose decision an answer was, as it was kept, on its own line: `not said` where no flag said it. */
const decidedLine = (decided: RunApproved['decided']) => `   whose decision: ${decidedWords(decided)}`;

/** What a retry asks beside its way, each where it was typed. */
const askedOf = ({
  model,
  round,
  message,
  budget,
  check,
}: {
  model?: string;
  round: boolean;
  message?: string;
  budget?: number;
  check?: string;
}) => ({
  ...(model !== undefined ? { model } : {}),
  ...(round ? { round } : {}),
  ...(message !== undefined ? { message } : {}),
  ...(budget !== undefined ? { budget } : {}),
  ...(check !== undefined ? { check } : {}),
});

/**
 * `nemia retry <runId> [<step>] [--continue | --fresh | --model <m> | --recheck [--check <name>] | --round] [--answer]... [--message]
 * [--budget]`.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function retry(args: Args) {
  const command = RETRY_WORDS.name;
  const runId = runOf(args);
  const round = switchArg(args, 'round');
  const namespace = await namespaceOfRun(command, runId);
  const step = await stepOf(command, args, namespace, `nemia retry ${runId} <step> --round`);
  const typedAnswers = listArg(args, 'answer');
  const mode = textArg(args, 'mode') ?? 'continue';
  const model = textArg(args, 'model');
  const message = textArg(args, 'message');
  const budget = amountArg(args, 'budget');
  const check = textArg(args, 'check');
  const way: RunRetry['mode'] = mode === 'fresh' || mode === 'recheck' ? mode : 'continue';
  const payload = switchArg(args, 'off')
    ? { off: true, ...(round ? { round } : {}) }
    : {
        mode: way,
        ...askedOf({ model, round, message, budget, check }),
        ...decidedGiven(args),
        ...(round ? {} : await answersOf(command, runId, step, typedAnswers)),
      };
  const answer = await asked(command, (c) => c.runs.retry({ params: { namespace, name: runId, step }, payload }));
  said(
    retryLines(answer, {
      runId,
      step,
      round,
      mode: way,
      ...(model !== undefined ? { model } : {}),
      ...(budget !== undefined ? { budget } : {}),
      ...(message !== undefined ? { message } : {}),
      answered: typedAnswers.length > 0,
    }),
  );
  return 0;
}

/**
 * The budgets `--budget <step>=<amount>` gives, each the step's name and dollars above zero (`dollarsOf`); refused, exit 2, showing the
 * line to type. Which steps they may name is the approval's.
 * @param typed Each `--budget` as typed, `<step>=<amount>`.
 * @param runId The run's id, said in the refusal's line to type.
 * @param step The step at its gate, said in the refusal's line to type.
 */
export function budgetsOf(typed: readonly string[], runId: string, step: string) {
  return typed.map((value) => {
    const at = value.lastIndexOf('=');
    const name = at > 0 ? value.slice(0, at).trim() : '';
    const usd = at > 0 ? dollarsOf(value.slice(at + 1).trim()) : undefined;
    if (!name || usd === undefined)
      throw new Refused(
        `--budget ${value} is not a step and an amount: give the step after the gate and its cap in dollars above zero, in digits — nemia approve ${runId} ${step} --budget <step>=<amount>, like --budget implement=60.`,
      );
    return { step: name, usd };
  });
}

/**
 * The changes `--accept` or `--decline <node>/<name>` gives, each the node that applies it and its name; refused, exit 2, showing the line
 * to type. Which items they may name is the approval's.
 * @param flag The flag the values were typed under.
 * @param typed Each value as typed, `<node>/<name>`.
 * @param runId The run's id, said in the refusal's line to type.
 * @param step The step at its gate, said in the refusal's line to type.
 */
export function changesNamed(flag: 'accept' | 'decline', typed: readonly string[], runId: string, step: string) {
  return typed.map((value) => {
    const at = value.indexOf('/');
    const node = at > 0 ? value.slice(0, at).trim() : '';
    const name = at > 0 ? value.slice(at + 1).trim() : '';
    if (!node || !name)
      throw new Refused(
        `--${flag} ${value} is not a node and a change: give the node that applies it and the change's name, as nemia decide ${runId} lists them — nemia approve ${runId} ${step} --${flag} <node>/<name>.`,
      );
    return { node, name };
  });
}

/** The `--decline-file`s given for `step`, each cut at a path its gate lists or shows now; the gate is read only where one was typed. */
async function declinesOf(command: string, runId: string, step: string, typed: readonly string[]) {
  if (!typed.length) return [];
  const run = wholeOf(await asked(command, (c) => c.runs.show({ params: { name: runId }, query: {} })));
  const gate = run.status.steps?.find((s) => s.name === step)?.gate;
  const listed = [...(gate?.files?.items ?? []), ...(gate?.files?.unasked ?? [])].map((f) => f.path);
  return typed.map((value) => ({ ...declineTyped(value, listed), answer: 'decline' as const }));
}

/** A count of files, in words. */
const filesWords = (count: number) => (count === 1 ? '1 file' : `${count} files`);

/** What an approval gave beside its words: each cap, each change accepted or declined, and how many files go on with no yes. */
const givenLines = ({ caps, accepted, declined, notAccepted }: RunApproved) => [
  ...(caps ?? []).map(
    (c) => `   cap  ${c.step} ${dollars(c.usd)}${c.above && c.workflow !== null ? ` (above the workflow's ${dollars(c.workflow)})` : ''}`,
  ),
  ...(accepted ?? []).map((d) => `   accepted  ${d.node}/${d.name}`),
  ...(declined ?? []).map((d) => `   declined  ${d.node}/${d.name}`),
  ...(notAccepted ? [`   not accepted  ${filesWords(notAccepted)}, shown at the gate and landing as they are`] : []),
];

/** What the next tick files once a step is approved, in words. */
const thenWords = ({ step, next, hold }: RunApproved) =>
  hold
    ? 'what follows waits, but for any change it accepted'
    : next === 'step'
      ? `the next tick files ${step}`
      : next === 'waiting'
        ? 'the next tick files what waits on it'
        : 'nothing waits on it: its run can be decided';

/**
 * What `nemia approve` printed: an approval taken back (`--off`), the loop accepted as it stands, or the try approved, with what, each cap
 * it set, and the file.
 * @param approved What the api answers of the approval.
 * @param runId The run's id.
 * @param answered Whether answers were given with the approval.
 */
export const approveLines = (approved: RunApproved, runId: string, answered: boolean) => {
  const { step, try: tryNo, message, file, loop, takenBack, stray, hold, sentBack, unanswered, decided } = approved;
  if (takenBack && stray)
    return [
      `${runId}  taken back: a record at the approval of try ${tryNo} of ${step} that read as no approval, set aside as it was — ${loop ? `${step}'s loop waits on you again` : `${step} waits at its gate again`}: nemia approve ${runId} ${step}`,
      `   ${file}`,
    ];
  if (takenBack && loop)
    return [
      `${runId}  taken back: the acceptance of try ${tryNo} of ${step} as it stands, given at ${approved.at} — its loop waits on you again: nemia retry ${runId} ${step} --round, or nemia approve ${runId} ${step} --message "<why>"`,
      `   ${file}`,
    ];
  if (takenBack && sentBack)
    return [
      `${runId}  taken back: the work sent back to ${sentBack.step} — ${step} waits at its gate again: nemia approve ${runId} ${step}`,
      `   ${file}`,
    ];
  if (sentBack)
    return [
      `${runId}  sent back: the next tick files try ${sentBack.try} of ${sentBack.step} with your words, then ${step} again`,
      ...unansweredLines(unanswered),
      decidedLine(decided),
      `   ${file}`,
    ];
  if (takenBack)
    return [
      `${runId}  taken back: the approval of try ${tryNo} of ${step}, given at ${approved.at} — ${step} waits at its gate again: nemia approve ${runId} ${step}`,
      `   ${file}`,
    ];
  if (loop)
    return [
      `${runId}  accepted: try ${tryNo} of ${step} as it stands, its findings open — ${thenWords(approved)}`,
      ...unansweredLines(unanswered),
      decidedLine(decided),
      `   ${file}`,
    ];
  const words = answered ? ', with your answers' : message !== null ? ', with your words' : '';
  return [
    `${runId}  approved: try ${tryNo} of ${step}${words} — ${thenWords(approved)}`,
    ...(hold
      ? [`   held until ${runList(awaitedNames(hold.runs, hold.cards))} succeeds — nemia hold ${runId} --off goes on without it`]
      : []),
    ...givenLines(approved),
    decidedLine(decided),
    `   ${file}`,
  ];
};

/**
 * `nemia approve <runId> [<step>] [--answer <n>=<letter>]... [--budget <step>=<amount>]... [--accept <node>/<name>]...
 * [--decline <node>/<name>]... [--accept-file <path>]... [--decline-file <path>=<words>]... [--message "<words>"]
 * [--own | --word-of <user>]`, or `nemia approve <runId> <step> --off`, an approval taken back.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function approve(args: Args) {
  const command = APPROVE_WORDS.name;
  const runId = runOf(args);
  const namespace = await namespaceOfRun(command, runId);
  const step = await stepOf(command, args, namespace, `nemia approve ${runId} <step>`);
  const typedAnswers = listArg(args, 'answer');
  const typedBudgets = listArg(args, 'budget');
  const typedAccepts = listArg(args, 'accept');
  const typedDeclines = listArg(args, 'decline');
  const declinedFiles = listArg(args, 'declineFile');
  const files = [
    ...listArg(args, 'acceptFile').map((path) => ({ path, answer: 'accept' as const })),
    ...(await declinesOf(command, runId, step, declinedFiles)),
  ];
  const message = textArg(args, 'message');
  const payload = {
    ...(switchArg(args, 'off') ? { off: true } : {}),
    ...(message !== undefined ? { message } : {}),
    ...decidedGiven(args),
    ...(typedBudgets.length ? { budgets: budgetsOf(typedBudgets, runId, step) } : {}),
    ...(typedAccepts.length ? { accepted: changesNamed('accept', typedAccepts, runId, step) } : {}),
    ...(typedDeclines.length ? { declined: changesNamed('decline', typedDeclines, runId, step) } : {}),
    ...(files.length ? { files } : {}),
    ...(await answersOf(command, runId, step, typedAnswers)),
  };
  const approved = await asked(command, (c) => c.runs.approve({ params: { namespace, name: runId, step }, payload }));
  said(approveLines(approved, runId, typedAnswers.length > 0));
  return 0;
}

/** `text` in a fence longer than any run of backticks inside it, so what it quotes cannot close it. */
const fenced = (text: string, info: string) => {
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((ticks) => ticks.length + 1)));
  return [`${fence}${info}`, text, fence];
};

/**
 * What `nemia say` printed: the words kept for a try whose session has not begun, or said to which try and journalled where; then the
 * words, fenced.
 * @param runId The run's id.
 * @param step The step the words were said to.
 */
export const sayLines = ({ at, attempt, text, try: tryNo, taskId, kept }: RunSaid, runId: string, step: string) => [
  kept
    ? `${runId}  kept for ${step}, try ${tryNo ?? 1}, at ${at} — not delivered: no session of ${step} runs yet, and it reads the words as it starts`
    : `${runId}  said to ${step}, try ${tryNo ?? ''}${attempt > 1 ? `, attempt ${attempt}` : ''}, at ${at} — journalled on ${taskId ?? ''}: nemia decide ${runId} prints it under the step`,
  ...fenced(text, 'text')
    .flatMap((l) => l.split('\n'))
    .map((line) => `   ${line}`),
];

/**
 * `nemia say <runId> <step> <words...>`: the words to the step's running session, from the caller the token says. `--as`, retired, never
 * reaches here: its words' check refuses it (`SAY_WORDS`).
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function say(args: Args) {
  const command = SAY_WORDS.name;
  const runId = runOf(args);
  const step = textArg(args, 'step') ?? '';
  const namespace = await namespaceOfRun(command, runId);
  const payload = { text: textArg(args, 'text') ?? '' };
  said(sayLines(await asked(command, (c) => c.runs.say({ params: { namespace, name: runId, step }, payload })), runId, step));
  return 0;
}
