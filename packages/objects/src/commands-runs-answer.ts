/**
 * The words of the run's verbs that answer what waits on a person: `nemia retry` (another try of a step, or another round of a loop),
 * `nemia approve` (a step at its gate, or a loop out of rounds ended) and `nemia say` (words to a step's session); and the `--answer` flag
 * retry and approve take (`answerFlag`, `ANSWER_HELP`), whose values the client resolves into the `answers` the api takes. What a check
 * needs of the orchestrator (a message's or a budget's own refusal) is the handler's to refuse. Pure.
 */
import { type Args, type CommandWords, commandLine, type Flag } from './command.ts';
import { DECIDED_HELP, DECIDED_USAGE, decidedBoth, decidedFlags, saysDecided } from './commands-decided.ts';
import { NAMESPACE_FOUND, RETIRED_KEY, RUN_NAMED } from './commands-flags.ts';

/** What `nemia retry`'s and `nemia approve`'s help say of `--answer`. */
const ANSWER_HELP = [
  '--answer <n>=<letter>: answer question n, numbered as nemia decide',
  '<runId> prints them, with the option its letter names; once for each',
  'question: "<n>=a,c" chooses several where it takes several,',
  '"<n>=a: <words>" adds your own words, "<n>: <words>" says words',
  'alone, "<n>=none" says none of its options fits; --message is',
  'then the note under your answers',
] as const;

/**
 * The `--answer` flag of `nemia <verb>`, given once for each question: the command line's alone, the api taking `answers` as data.
 * @param verb The command the flag belongs to, as its refusal names it.
 */
const answerFlag = (verb: 'retry' | 'approve') =>
  ({
    flag: '--answer',
    kind: 'text',
    key: 'answer',
    many: true,
    port: { keys: ['answers'] },
    takes: `--answer takes a question's number and the letter of its option, as nemia decide <runId> prints them: nemia ${verb} <runId> <step> --answer 1=a`,
  }) satisfies Flag;

/** The `--answer` values typed, in the order given: none where none were. */
const typedOf = (args: Args) => {
  const value = args.answer;
  return (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []) satisfies readonly string[] as readonly string[];
};

/** The values typed of a flag given many times, in the order given: none where none were. */
const manyOf = (given: Args[string]) => (Array.isArray(given) ? given : typeof given === 'string' ? [given] : []);

/** The text under `key`, or undefined where none was given. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/** The refusal of `nemia retry --round` given what another round does not take: answers, words, or a model. */
function roundRefusal(args: Args) {
  const budget = typeof args.budget === 'number' ? { budget: args.budget } : {};
  const line = commandLine(RETRY_WORDS, args, { round: true, ...budget });
  if (typedOf(args).length || textOf(args, 'message') !== undefined || textOf(args, 'model') !== undefined)
    return `nemia retry --round asks for another round of a loop, which takes no answers, words or model: ${line}. To try one step again with them, name it without --round: nemia retry <runId> <step> --message "<answer>".`;
  return null;
}

/**
 * The refusal of `--own` or `--word-of` on a retry that answers nothing: a recheck, a round, or a try asked with no words and no answer.
 */
function undecidedRefusal(args: Args) {
  if (!saysDecided(args)) return null;
  const answers =
    args.round !== true && args.mode !== 'recheck' && (textOf(args, 'message') !== undefined || typedOf(args).length > 0);
  return answers
    ? decidedBoth(args)
    : `--own and --word-of say whose decision an answer was, and this retry answers nothing: leave them out, or answer the step, nemia retry <runId> <step> --message "<answer>" ${DECIDED_USAGE}.`;
}

/** The refusal of `nemia retry` naming no step and no round: the step to try again, or `--round` for a loop's. */
function stepRefusal(args: Args) {
  if (textOf(args, 'step') !== undefined) return null;
  const runId = textOf(args, 'runId') ?? '<runId>';
  return `nemia retry takes the step to try again: nemia retry ${runId} <step>. For another round of a loop out of rounds, say --round: nemia retry ${runId} [<step>] --round.`;
}

/** The refusal of `--answer` beside `--recheck`, which files no session to read the answers, or null. */
function recheckAnswerRefusal(args: Args) {
  const command = commandLine(RETRY_WORDS, args);
  return args.mode === 'recheck' && typedOf(args).length
    ? `--answer carries your answers into the try's brief, and --recheck files no session to read them — it runs the check again, and nothing else. Recheck without answers (${command} --recheck), or give them to a session: ${command} --answer <n>=<letter>.`
    : null;
}

/**
 * The refusal of `--check` on a try that is no recheck: it names the one check a recheck runs again, and a session runs none of its own.
 */
function checkRefusal(args: Args) {
  if (typeof args.check !== 'string' || args.mode === 'recheck') return null;
  const command = commandLine(RETRY_WORDS, args);
  return `--check names the one refused check a recheck runs again, and this try is no recheck. Add --recheck (nemia retry <runId> <step> --recheck --check ${args.check}), or leave --check out: ${command}.`;
}

/**
 * The refusal of `--off` beside what asks something: a way other than continue, a model, a check, words, answers or a cap. A take-back
 * asks nothing, it sets the ask aside.
 */
function offRefusal(args: Args) {
  if (args.off !== true) return null;
  const asks =
    (args.mode !== undefined && args.mode !== 'continue' && args.mode !== 'nudge') ||
    args.model !== undefined ||
    args.check !== undefined ||
    args.message !== undefined ||
    typedOf(args).length > 0 ||
    args.budget !== undefined ||
    saysDecided(args);
  if (!asks) return null;
  const runId = textOf(args, 'runId') ?? '<runId>';
  const step = textOf(args, 'step');
  const line =
    args.round === true
      ? `nemia retry ${runId}${step === undefined ? '' : ` ${step}`} --round --off`
      : `nemia retry ${runId} ${step ?? '<step>'} --off`;
  return `--off takes back an ask and asks nothing, so it takes no --fresh, --model, --recheck, --check, --message, --answer, --budget, --own or --word-of: ${line}. To ask again once it is taken back, leave --off out.`;
}

/**
 * The refusal of `nemia retry`'s arguments before anything is read, of what needs nothing of the orchestrator: `--off` beside what asks
 * something; a round given answers, words or a model; no step and no round; answers beside a recheck; `--check` on a try that is no
 * recheck; `--own` or `--word-of` on a retry that answers nothing, or both. A message or a budget a try does not take, and a `--check` that names no refused check of the step, is the handler's to refuse.
 * @param args The command line's arguments, by key.
 */
export const retryRefusal = (args: Args) =>
  offRefusal(args) ??
  (args.round === true ? roundRefusal(args) : (stepRefusal(args) ?? recheckAnswerRefusal(args) ?? checkRefusal(args))) ??
  undecidedRefusal(args);

/** `nemia retry`: another try of a step, or with `--round` another round of a loop out of rounds. */
export const RETRY_WORDS = {
  name: 'retry',
  port: { own: NAMESPACE_FOUND },
  served: [{ endpoint: 'runs.retry' }],
  usage:
    '<runId> [<step>] [--continue | --fresh | --model <m> | --recheck [--check <name>] | --round] [--answer <n>=<letter>]... [--message "<answer>"] [--own | --word-of <user>] [--budget <amount>] | <runId> <step> --off | <runId> [<step>] --round --off',
  help: [
    'try a step waiting on you again, once, on the next tick:',
    '--continue (default) continues its session, told what happened;',
    '--fresh a new session on its branch; --model <m> the same, on m;',
    '--recheck runs its check again, and files no session;',
    '--check <name>, with --recheck: that refused check alone, the others kept;',
    '--round: once more — a loop out of rounds goes round again, once,',
    'the step it loops to continued, then a new reviewer; the step is the',
    'one that closes the loop, left out where the run has one loop;',
    '--message "<answer>" goes into the try\'s brief, as ## Your answer:',
    'for a step that signed off blocked, the answer to its needs — or',
    'what you have to say to any step you try again; not with --recheck',
    'or --round. The next argument is the answer, whatever it starts with;',
    'where the step asks questions, those you leave unanswered are named;',
    "an answer that is only one of these flags' names goes as --message=<answer>;",
    '--budget <amount>: for a step with a budget that waits on you, its',
    'cap raised to that many dollars, above its cap and what it has cost;',
    'with --round, the cap of a step of the loop over its budget;',
    ...DECIDED_HELP,
    ...ANSWER_HELP,
    '--off: take back the try asked of the step and not yet filed, or with',
    '--round the round asked of its loop: the ask is set aside, never',
    'deleted, and the step waits on you again',
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name', port: RUN_NAMED },
      { key: 'step', takes: 'optional', kind: 'name' },
    ],
    flags: [
      { flag: '--continue', kind: 'switch', sets: { mode: 'continue' }, way: true },
      { flag: '--fresh', kind: 'switch', sets: { mode: 'fresh' }, way: true },
      { flag: '--recheck', kind: 'switch', sets: { mode: 'recheck' }, way: true },
      {
        flag: '--model',
        kind: 'name',
        key: 'model',
        sets: { mode: 'fresh' },
        way: true,
        takes: '--model takes the model to run the new session on: nemia retry <runId> <step> --model <m>',
      },
      {
        flag: '--check',
        kind: 'name',
        key: 'check',
        takes: '--check takes the refused check to run again, by its name: nemia retry <runId> <step> --recheck --check <name>',
      },
      { flag: '--round', kind: 'switch', key: 'round', way: true },
      { flag: '--off', kind: 'switch', key: 'off' },
      {
        flag: '--message',
        kind: 'text',
        key: 'message',
        takes: '--message takes what to tell the step, quoted: nemia retry <runId> <step> --message "<answer>"',
        twice: 'nemia retry takes --message once: put the whole answer in it, quoted — nemia retry <runId> <step> --message "<answer>".',
      },
      answerFlag('retry'),
      ...decidedFlags('nemia retry', 'nemia retry <runId> <step> --message "<answer>"'),
      {
        flag: '--budget',
        kind: 'amount',
        key: 'budget',
        takes: "the most the step's tries may cost together, in dollars, above what they have cost",
        form: 'nemia retry <runId> <step> --budget <amount>, or for a round nemia retry <runId> [<step>] --round --budget <amount>',
        twice: 'nemia retry takes --budget once: the cap to raise the step to, in dollars — nemia retry <runId> <step> --budget <amount>.',
      },
    ],
    defaults: { mode: 'continue' },
    unknown: (arg) =>
      `nemia retry does not take ${arg}. It takes one of --continue, --fresh, --model <m>, --recheck, --round, and --check <name>, --message "<answer>", --own, --word-of <user> and --budget <amount>, or --off.`,
    oneWay: 'nemia retry asks for one try, one way: pick one of --continue, --fresh, --model <m>, --recheck, --round.',
    apart: (flag) =>
      `--message takes what to tell the step, and ${flag} is one of nemia retry's own flags, so the answer was left out: nemia retry <runId> <step> --message "<answer>". If ${flag} is the whole answer, give it as --message=${flag}.`,
  },
  check: retryRefusal,
  writes: true,
  ticks: true,
  class: 'answer',
  only: { side: 'cli', why: "the api serves it as the Run's `retry` of `objects`' Api, calling this handler" },
} as const satisfies CommandWords;

/**
 * The refusal of an approval's words before anything is read: `--message` given only blanks, or `--own` beside `--word-of`.
 * @param args The command line's arguments, by key.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export const approveRefusal = (args: Args): string | null => {
  const message = textOf(args, 'message');
  if (args.off === true)
    return saysDecided(args) ||
      message !== undefined ||
      args.answer !== undefined ||
      args.budget !== undefined ||
      args.decline !== undefined ||
      args.accept !== undefined ||
      args.acceptFile !== undefined ||
      args.declineFile !== undefined
      ? `--off takes back an approval and gives none, so it takes no --message, --answer, --budget, --accept, --decline, --accept-file, --decline-file, --own or --word-of: ${commandLine(APPROVE_WORDS, args, { off: true })}.`
      : null;
  const wordless = message === undefined ? manyOf(args.declineFile).find((typed) => !/=\s*\S/.test(typed)) : undefined;
  if (wordless !== undefined)
    return `--decline-file ${wordless} says nothing of what is wrong, and the work goes back on your words. Say it after the path — ${commandLine(APPROVE_WORDS, args)} --decline-file "<path>=<words>" — or once for every file with --message "<words>".`;
  return message !== undefined && !message.trim()
    ? `--message is empty, and an approval's words are handed to every step after the gate: empty, they tell them nothing. Say what you approve, or on what terms — ${commandLine(APPROVE_WORDS, args)} --message "<words>" — or leave --message out.`
    : decidedBoth(args);
};

/**
 * A `--decline-file` as typed, read as the path of a file the gate lists or shows, and the words after its `=`: the longest listed path it
 * starts with, since a path may hold `=`; else cut at the first.
 * @param typed What was typed.
 * @param listed The paths the gate lists or shows.
 */
export function declineTyped(typed: string, listed: readonly string[]) {
  const [named] = listed.filter((p) => typed === p || typed.startsWith(`${p}=`)).sort((a, b) => b.length - a.length);
  const cut = typed.indexOf('=');
  const path = named ?? (cut < 0 ? typed : typed.slice(0, cut));
  const message = typed.slice(path.length + 1).trim();
  return { path, ...(message === '' ? {} : { message }) };
}

/** `nemia approve`: a step's try approved at its gate, or a loop out of rounds ended as it stands. */
export const APPROVE_WORDS = {
  name: 'approve',
  port: { own: NAMESPACE_FOUND },
  served: [{ endpoint: 'runs.approve' }],
  usage:
    '<runId> [<step>] [--answer <n>=<letter>]... [--budget <step>=<amount>]... [--accept <node>/<name>]... [--decline <node>/<name>]... [--accept-file <path>]... [--decline-file <path>=<words>]... [--message "<words>"] [--own | --word-of <user>] | <runId> <step> --off',
  help: [
    'let a step waiting at its gate hand on: what waits on it is filed on',
    'the next tick, and every step after the gate is handed your words',
    'under ## Approved. A step that asks questions is not approved until each',
    'has its --answer, whatever --message says, and nothing recommended is',
    'taken for you: nemia decide <runId> prints what it asks.',
    'To send it back instead, with what to change:',
    'nemia retry <runId> <step> --message "<objection>"',
    'Of a loop out of rounds — the step that closes it, or the run alone',
    'where it has one loop — enough: the loop ends on your words, with its',
    'findings open, --message "<why>" required. What waits on the looping',
    'step is filed as if it had said again: false, and every step after',
    'the loop is handed your words and those findings, under the heading',
    'of a loop ended as it stands.',
    'To go round once more instead: nemia retry <runId> [<step>] --round',
    ...DECIDED_HELP,
    ...ANSWER_HELP,
    '--budget <step>=<amount>: the cap of a step after the gate, in',
    'dollars, over what the step proposed for it; once for each step.',
    'Your approval makes the budgets the step proposed the caps of the',
    'steps after the gate, and auto never approves unasked a cap above',
    "a step's own budget",
    '--accept <node>/<name>: say yes to one change that widens access, listed',
    'at the gate (nemia decide lists them): a bare approve is refused while',
    'one waits, and only a person accepts it; once for each.',
    '--decline <node>/<name>: say no to one change listed at the gate (nemia',
    'decide lists them), by the node that applies it and its name; once for',
    'each. Every change not declined stands as a yes; declining all of them',
    'still approves the step.',
    '--accept-file <path>: say yes to one file a gate lists (nemia decide',
    'lists them), once for each; then every listed file needs an answer.',
    'With no file named, approving is a yes to every file listed.',
    '--decline-file <path>=<words>: say no to one file, with what is wrong;',
    'once for each, the words of --message where it has none. Any no',
    'approves nothing: the work goes back to the step that made it, and the',
    'files you accepted are not asked again until their content changes.',
    'It may name a file the gate shows as not accepted, too, and does so',
    'even where the gate held nothing, until the step after it is done.',
    'A step may ask you to wait on other work: approving it while a wait is',
    'open holds the run until that work succeeds, as nemia hold --until',
    'does; the changes you accepted are filed at once. nemia hold <runId>',
    '--off lets it go on now.',
    '--off: take back the approval of a step that stands approved while',
    'nothing it approved has been filed — an ending waiting on the base',
    'branch, held, or not yet ticked. The step waits at its gate again, and',
    'the hold that approval put is lifted with it.',
    'Of a loop ended as it stands, while nothing waiting on its step is',
    'filed: that acceptance taken back, and the loop waits on you again',
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name', port: RUN_NAMED },
      { key: 'step', takes: 'optional', kind: 'name' },
    ],
    flags: [
      answerFlag('approve'),
      {
        flag: '--budget',
        kind: 'text',
        key: 'budget',
        many: true,
        port: { keys: ['budgets'] },
        takes:
          '--budget takes a step after the gate and its cap in dollars: nemia approve <runId> <step> --budget <step>=<amount>, like --budget implement=60',
      },
      {
        flag: '--accept',
        kind: 'text',
        key: 'accept',
        many: true,
        port: { keys: ['accepted'] },
        takes:
          '--accept takes the node that applies a change and its name, as nemia decide lists them: nemia approve <runId> <step> --accept <node>/<name>',
      },
      {
        flag: '--decline',
        kind: 'text',
        key: 'decline',
        many: true,
        port: { keys: ['declined'] },
        takes:
          '--decline takes the node that applies a change and its name, as nemia decide lists them: nemia approve <runId> <step> --decline <node>/<name>',
      },
      {
        flag: '--accept-file',
        kind: 'text',
        key: 'acceptFile',
        many: true,
        port: { keys: ['files'] },
        takes:
          '--accept-file takes the path of a file the gate lists, as nemia decide prints it: nemia approve <runId> <step> --accept-file <path>',
      },
      {
        flag: '--decline-file',
        kind: 'text',
        key: 'declineFile',
        many: true,
        port: { keys: ['files'] },
        takes:
          '--decline-file takes the path of a file the gate lists and what is wrong with it: nemia approve <runId> <step> --decline-file "<path>=<words>"',
      },
      {
        flag: '--message',
        kind: 'text',
        key: 'message',
        takes: '--message takes the words that go with your approval, quoted: nemia approve <runId> [<step>] --message "<words>".',
        twice: 'nemia approve takes --message once: put all your words in it, quoted — nemia approve <runId> [<step>] --message "<words>".',
      },
      ...decidedFlags('nemia approve', 'nemia approve <runId> [<step>]'),
      { flag: '--off', kind: 'switch', key: 'off' },
    ],
    unknown: (arg) =>
      `nemia approve does not take ${arg}. It takes the run, the step, --answer <n>=<letter>, --budget <step>=<amount>, --accept <node>/<name>, --decline <node>/<name>, --accept-file <path>, --decline-file <path>=<words>, --message "<words>", and --own or --word-of <user>, or --off: nemia approve <runId> [<step>] [--answer <n>=<letter>]... [--budget <step>=<amount>]... [--accept <node>/<name>]... [--decline <node>/<name>]... [--accept-file <path>]... [--decline-file <path>=<words>]... [--message "<words>"] [--own | --word-of <user>], or nemia approve <runId> <step> --off.`,
  },
  check: approveRefusal,
  writes: true,
  ticks: true,
  class: 'answer',
  only: { side: 'cli', why: "the api serves it as the Run's `approve` of `objects`' Api, calling this handler" },
} as const satisfies CommandWords;

/** The refusal of `nemia say --as`, retired: an agent speaks with a token of its own, which says who it is. */
const SAY_AS_RETIRED =
  'nemia say --as is retired: an agent speaks with a token of its own, which says who it is. The person mints one with `nemia token add <name> --user <user>`, and the agent sends its words with it, no --as.';

/**
 * `nemia say`: words to a step's session, or kept for it until it begins; who says them is read off the token the client presents.
 * `--as`, the name an agent once spoke under, is retired: still read, so it is refused naming the token an agent speaks with, never
 * taken as words.
 */
export const SAY_WORDS = {
  name: 'say',
  served: [{ endpoint: 'runs.say' }],
  usage: '<runId> <step> "<words>"',
  help: [
    "tell a step's running session something, through its harness: the",
    "engine journals the words on the step's task, nemia get runs notes the step",
    'said to, and nemia decide prints them under it. A try that continues',
    'the session is handed them again, as ## Said to your session.',
    'Words to a step whose session has not begun (waiting for a slot, on',
    '--after, a hold or an earlier step) are kept, not delivered: the',
    'session is handed them once, as ## Said before you started. Where a',
    'try never begins, the next one is handed its words.',
    'Words are from whoever holds the token sent: a session its run filed',
    'speaks as its agent (WF_SESSION_TOKEN), an agent given a token of its',
    'own (nemia token add <name> --user <user>) as that agent. An',
    "agent's words reach the step under its name, never as yours",
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name', port: RUN_NAMED },
      { key: 'step', takes: 'required', kind: 'name' },
      { key: 'text', takes: 'rest', kind: 'text' },
    ],
    flags: [
      {
        flag: '--as',
        kind: 'name',
        key: 'as',
        takes: SAY_AS_RETIRED,
        port: { off: 'retired: the caller is who its token says' },
      },
    ],
    unknown: (arg) => `nemia say does not take ${arg}.`,
  },
  check: (args) => (args['as'] === undefined ? null : SAY_AS_RETIRED),
  writes: true,
  class: 'act',
  port: { own: { ...NAMESPACE_FOUND, from: RETIRED_KEY } },
  only: { side: 'cli', why: "the api serves it as the Run's `say` of `objects`' Api, calling this handler" },
} as const satisfies CommandWords;
