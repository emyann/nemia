/**
 * `nemia decide <run>`, a verb of the client's own (the untangle intent's Q14): the run's decision read from the api
 * (`GET /api/runs/:runId/decision`, `objects`' `RunDecision`, the one read model the board reads too) and its screen printed — what it
 * waits on, or what it produced: the over-budget line, what each branch touched, the lesson, the check-affecting diffs in full, what each
 * step consumed, where each branch stands, the collisions, the files each step waiting on you handed on, the questions it asks, numbered as
 * `--answer` names them, what stops each step, or the run waited on, with the ways out of it, and the commands it leaves a person: the
 * ways out and the commands are one numbered list. At a terminal it then asks which to run: what the pick leaves open is asked first, a
 * command that is confirmed is asked a yes, and its commands run in order as this client runs each verb, until one fails; a line that is
 * none of Nemia's commands (a `git` one) is printed and never run. Off a terminal it prints and runs nothing.
 *
 * `--local` is refused by the route, as for every command; `--sensitive <globs>` is sent as the read's `?sensitive=`. It prints the diffs
 * the decision shows in full, so it asks for them whole (`?diffs=*`): the api answers none whole unless asked.
 */
import readline from 'node:readline';
import {
  ACT_WORDS,
  type ActBlank,
  actArgv,
  actBlanks,
  actConfirmed,
  actJudged,
  actLine,
  actWith,
  type Blocker,
  DECIDE_WORDS,
  type DecideCommand,
  type Decidable,
  type DecisionQuestion,
  type RunDecision,
  type RunHolding,
  type ServedAct,
} from 'objects';
import { Refused } from '../refused.ts';
import { asked } from '../objects.ts';
import { textArg } from '../commands/requests.ts';
import { fileLines } from '../reads/file-lines.ts';
import { typedOf } from './typed.ts';

/** Where `decide` reads a person's answer, whether it asks at all, and how it runs a command it offers. */
export type DecideIo = {
  readonly input: NodeJS.ReadableStream;
  readonly output: NodeJS.WritableStream;
  readonly interactive: boolean;
  readonly run: (argv: readonly string[]) => Promise<number>;
};

/** `n` with its unit, plural where it is not one. */
const counted = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** What each branch touched, by group, and the agent-facing and check-affecting files among it; or why it is not known. */
const touchedLines = (d: Decidable) =>
  d.touched.flatMap(({ branch, radius }) =>
    'error' in radius
      ? [`touched  ${branch}: not known — ${radius.error}`]
      : [
          `touched  ${branch}: ${counted(radius.changes.length, 'file')}`,
          ...radius.groups.map(
            (g) => `  ${g.name}  ${counted(g.files, 'file')}  +${g.added} −${g.removed}${g.binary ? `  ${g.binary} binary` : ''}`,
          ),
          ...(radius.agentFacing.length ? [`  agent-facing: ${radius.agentFacing.join(', ')}`] : []),
          ...(radius.checkAffecting.length ? [`  check-affecting: ${radius.checkAffecting.join(', ')}`] : []),
        ],
  );

/** Each branch's check-affecting files in full, each cut where the read model cut it; or why they are not known. */
const inFullLines = (d: Decidable) =>
  d.sensitive.flatMap(({ branch, files, error }) =>
    error !== null
      ? [`in full  ${branch}: not known — ${error}`]
      : files.flatMap((f) => [
          `in full  ${branch}: ${f.path}`,
          ...f.lines.map((line) => `  ${line}`),
          ...(f.cut ? [`  … ${counted(f.cut, 'line')} more`] : []),
        ]),
  );

/** What each step consumed, then the total and the run's cost. */
const usedLines = (d: Decidable) => [
  ...Object.entries(d.used).map(([step, u]) => `used  ${step}: ${u.used}, ${u.cost}`),
  ...(Object.keys(d.used).length ? [`used  total: ${d.total.used}, ${d.total.cost}`] : []),
  ...(d.cost !== null ? [`cost  ${d.cost}`] : []),
];

/** The skills each try's session loaded, with where each was held, then the line saying the brief names skills none loaded. */
const skillLines = (d: Decidable) => [
  ...d.skills.map(
    (s) => `skills  ${s.step} try ${s.try}: ${s.skill} (${s.origin ?? 'origin not known'}${s.by === 'path' ? ', read by path' : ''})`,
  ),
  ...(d.unloaded !== null ? [`skills  ${d.unloaded.said}`] : []),
];

/** Where each branch stands against the base, how much it changed, and whether it still merges. */
const standingLines = (d: Decidable) =>
  d.standings.map((s) => `${s.branch}  ${s.said}${s.stat !== null ? `  ${s.stat}` : ''}${s.merge !== null ? `  · ${s.merge.said}` : ''}`);

/** The collisions a decision reads: the whole in one line, then each branch that does not merge. */
const collisionLines = (d: Decidable) =>
  d.collisions === null ? [] : [d.collisions.said, ...d.collisions.colliding.map((c) => `  ${c.said}`)];

/** One question as asked: its number and title, its body, each option by its letter, the recommended marked, and how many it takes. */
const questionBlock = (q: DecisionQuestion) => [
  `  ${q.number}. ${q.title}`,
  ...(q.body.trim()
    ? q.body
        .trim()
        .split('\n')
        .map((line) => `     ${line}`)
    : []),
  ...q.options.map((o) => `     ${o.letter}  ${o.label}${o.meaning ? ` — ${o.meaning}` : ''}${o.recommended ? '  (recommended)' : ''}`),
  `     ${q.multiple ? 'choose one or more' : 'choose one'}, answer in your own words, or none (${q.number}=none)`,
];

/** The files each step waiting on you named, each with why it was handed on and its before. None for a decision with none. */
const handedLines = (d: Decidable) =>
  (d.files ?? []).flatMap(({ step, files }) => [`${step} handed on:`, ...fileLines(files).map((line) => `  ${line}`)]);

/**
 * What each step waiting on you asks, numbered as `--answer <n>=<letter>` names them back: the step, then each field it asked under and its
 * questions. None for a decision read before them.
 */
const questionLines = (d: Decidable) =>
  (d.questions ?? []).flatMap(({ step, questions }) => [
    `${step} asks:`,
    ...questions.flatMap((q, i) => [...(questions[i - 1]?.field === q.field ? [] : [`${q.field}:`]), ...questionBlock(q)]),
  ]);

/**
 * What each step waiting at its gate will carry out once approved: each change by its action, node and name and its title, and the line
 * that declines one (`nemia approve <runId> <step> --decline <node>/<name>`); of a definition item the objects it changes and, where it
 * widens access, the lines and the --accept it needs. None for a decision with none listed.
 */
const changeLines = (d: Decidable, runId: string) =>
  (d.changes ?? []).flatMap(({ step, changes }) => [
    `${step} will carry out, unless you decline (nemia approve ${runId} ${step} --decline <node>/<name>):`,
    ...changes.flatMap((c) => [
      `  ${c.action}  ${c.node}/${c.name}  ${c.title}${c.declined ? '  (declined)' : ''}${c.accepted ? '  (accepted)' : ''}`,
      ...c.objects.map((o) => `      ${o.verb} ${o.kind} ${o.name}`),
      ...(c.widenedBy !== null && c.widenedBy.length > 0
        ? [
            ...c.widenedBy.map((line) => `      widens access: ${line}`),
            ...(c.accepted || c.declined
              ? []
              : [`      unanswered: say yes or no, nemia approve ${runId} ${step} --accept ${c.node}/${c.name} (or --decline)`]),
          ]
        : []),
      ...(c.warnings ?? []).map((line) => `      to know: ${line}`),
      ...(c.message === null ? [] : [`      cannot apply as it stands: ${c.message}`]),
    ]),
  ]);

/** The start of the id of a content, which the git place names `<mode>:<id>`. */
const contentId = (content: string) => content.slice(content.indexOf(':') + 1).slice(0, 12);

/** One file of a gate as its line says it: its change, its path, and the start of its content's id, none for a file removed. */
const gateFileLine = ({ change, path, content }: { change: string; path: string; content: string | null }) =>
  `  ${change}  ${path}${content === null ? '' : `  ${contentId(content)}`}`;

/** The files a gate shows and asks nothing about, under a line of their own that says how one is declined; none where it shows none. */
const unaskedLines = ({ step, files }: NonNullable<Decidable['gateFiles']>[number], runId: string) => {
  const shown = files.unasked ?? [];
  if (!shown.length) return [];
  return [
    `${step} does not ask about these, and they land not accepted (decline one: nemia approve ${runId} ${step} --decline-file <path>="<what is wrong>"):`,
    ...shown.map(gateFileLine),
    ...(files.unaskedMore ? [`  and ${files.unaskedMore} more`] : []),
  ];
};

/** The files each gate asks a yes for, where it waits on you, then those it only shows, or why they are not read. */
const gateFileLines = (d: { readonly gateFiles?: Decidable['gateFiles'] }, runId: string) =>
  (d.gateFiles ?? []).flatMap((gate) => {
    const { step, files } = gate;
    if (files.message !== null) return [`${step} asks about files: ${files.message}`];
    return [
      ...(files.items.length
        ? [`${step} asks a yes for each file (decline one: nemia approve ${runId} ${step} --decline-file <path>="<what is wrong>"):`]
        : []),
      ...files.items.map((f) => `${gateFileLine(f)}${f.accepted ? '  (accepted)' : ''}`),
      ...unaskedLines(gate, runId),
    ];
  });

/** What stops a step or a run, as a decision says it: the words it is told under, and its blocker. */
type Stop = { readonly of: string; readonly blocker: Blocker };

/** One line of the numbered list a person picks from: its commands to run in order, or a line that is theirs to type. */
type Pick = { readonly acts: readonly ServedAct[] } | { readonly typed: string };

/** What stops the run, in the order said: each step's own, or the runs it waits on and is held until. */
const stopsOf = (decision: RunDecision) => {
  if ('commands' in decision)
    return (decision.blockers ?? []).map(({ step, check, part, blocker }) => {
      const by = part === undefined ? check : `part ${part}`;
      return { of: by === undefined ? `${step} is stopped` : `${step} is stopped by ${by}`, blocker };
    }) satisfies Stop[];
  const waits = 'waiting' in decision ? decision.waiting.blockers : [];
  const holds = 'holding' in decision ? (decision.holding?.blockers ?? []) : [];
  return [...waits, ...holds].map((blocker) => ({ of: 'stopped', blocker })) satisfies Stop[];
};

/** The remedies of a stop that a person can run, in the order offered. */
const runnable = ({ blocker }: Stop) => blocker.remedies.flatMap((remedy) => ('acts' in remedy ? [{ acts: remedy.acts }] : []));

/** Everything `decision` leaves a person to pick, in the order it is numbered: the ways out of each stop, then the commands. */
const picksOf = (decision: RunDecision) =>
  [
    ...stopsOf(decision).flatMap(runnable),
    ...('commands' in decision ? decision.commands : []).map(({ act, command }) => (act === null ? { typed: command } : { acts: [act] })),
  ] satisfies Pick[];

/** A remedy under its name, numbered `number` where it is commands, in order; else what to do in words and where it is read. */
const remedyLines = (remedy: Blocker['remedies'][number], at: number, number: number) => {
  const name = `${remedy.name}${at === 0 ? '  (recommended)' : ''}`;
  return 'acts' in remedy
    ? [`  ${number}. ${name}`, ...remedy.acts.map(({ line }) => `    ${line}`)]
    : [`  ${name}`, `    ${remedy.hint}`, ...(remedy.link === undefined ? [] : [`    ${remedy.link}`])];
};

/** What stops the run, each with what went wrong and its ways out, the recommended first, numbered on from one stop to the next. */
const stopLines = (stops: readonly Stop[]) => {
  let number = 0;
  return stops.flatMap(({ of, blocker }) => [
    `${of} (${blocker.reason})`,
    ...blocker.message.split('\n').map((line) => `  ${line}`),
    ...blocker.remedies.flatMap((remedy, at) => remedyLines(remedy, at, 'acts' in remedy ? ++number : number)),
  ]);
};

/** A command as offered: its number, its label, the line, and what is said of it. */
const offered = (c: DecideCommand, number: number) => `${number}. ${c.label}: ${c.command}${c.said !== null ? `  — ${c.said}` : ''}`;

/** What lifts a hold that may still lift on its own: said, since nothing is asked of the person. */
const liftLines = (runId: string, { waitingOnYou, runs }: RunHolding) =>
  waitingOnYou || (runs.length > 0 && runs.every((r) => r.released)) ? [] : [`nemia hold ${runId} --off lifts it`];

/**
 * The screen of `decision`, run `runId`'s: every line, each but the head indented.
 * @param runId The run's id, the screen's head.
 * @param decision The run's decision as the api answers it.
 */
export function decisionLines(runId: string, decision: RunDecision) {
  const body = (lines: readonly string[]) => [runId, '', ...lines.map((line) => (line === '' ? '' : `  ${line}`))];
  const stopped = (words: readonly string[]) => {
    const stops = stopLines(stopsOf(decision));
    return body([...words, ...(stops.length ? ['', ...stops] : [])]);
  };
  const said = (message: string | null) => (message === null ? [] : [message]);
  if ('waiting' in decision)
    return stopped([
      decision.waiting.word,
      ...said(decision.waiting.message),
      ...(decision.holding
        ? [`${decision.holding.word} as well`, ...said(decision.holding.message), ...liftLines(runId, decision.holding)]
        : []),
    ]);
  if ('holding' in decision)
    return stopped([decision.holding.word, ...said(decision.holding.message), ...liftLines(runId, decision.holding)]);
  if ('running' in decision) {
    const shown = gateFileLines(decision, runId);
    return body([
      ...(decision.held ? [`held at the cap on runs in flight: ${decision.held.inFlight} in flight of ${decision.held.cap}`] : []),
      'still running — nothing to decide yet',
      ...(shown.length ? ['', ...shown] : []),
    ]);
  }
  if ('nothing' in decision) return body([decision.nothing]);
  const d = decision;
  const stops = stopsOf(d);
  const fixes = stops.flatMap(runnable).length;
  const sections = [
    d.overBudget !== null ? [d.overBudget] : [],
    touchedLines(d),
    [`lesson  ${d.lesson.said}`],
    inFullLines(d),
    usedLines(d),
    skillLines(d),
    standingLines(d),
    collisionLines(d),
    handedLines(d),
    questionLines(d),
    changeLines(d, runId),
    gateFileLines(d, runId),
    stopLines(stops),
    d.commands.map((c, at) => offered(c, fixes + at + 1)),
  ].filter((lines) => lines.length);
  return body(sections.flatMap((lines, at) => (at === 0 ? lines : ['', ...lines])));
}

/** Asks a person one thing and answers what they typed. */
type Ask = (words: string) => Promise<string>;

/** What a person gives one open argument, read as its command takes it; refused where they give none, or not what it takes. */
async function given(blank: ActBlank, ask: Ask) {
  const name = 'choice' in blank ? blank.choice.join('|') : blank.open;
  const words = (await ask(`${name}: `)).trim();
  const taken = 'choice' in blank ? blank.choice.find((c) => String(c) === words) : blank.amount ? Number(words) : words;
  if (words === '' || taken === undefined || Number.isNaN(taken))
    throw new Refused(`the command needs its ${name}: type nemia decide again and say it, or type the command yourself`);
  return taken;
}

/** An act with what it leaves open asked of the person, a value of it that its command would refuse refused here. */
async function filled(act: ServedAct, ask: Ask) {
  const values: Record<string, string | number> = {};
  for (const blank of actBlanks(ACT_WORDS, act)) values[blank.key] = await given(blank, ask);
  const whole = actWith(ACT_WORDS, act, values);
  const argv = actJudged(ACT_WORDS, whole) === null ? actArgv(ACT_WORDS, whole) : null;
  if (argv === null) throw new Refused(`${act.line} does not take that: type nemia decide again and say it, or type the command yourself`);
  return { argv, line: actLine(ACT_WORDS, whole), confirmed: actConfirmed(ACT_WORDS, whole) };
}

/**
 * Asks at a terminal which of `picks` to run: what its commands leave open is asked first, then a yes where one is confirmed, and they run
 * in order as this client runs each, until one fails; a line that is the person's to type is printed, never run. Answers the exit code
 * of the last command run, 0 where none is.
 */
async function picked(picks: readonly Pick[], io: DecideIo) {
  const prompt = readline.createInterface({ input: io.input, terminal: false });
  const lines = prompt[Symbol.asyncIterator]();
  const ask: Ask = async (words) => {
    io.output.write(words);
    const line = await lines.next();
    return line.done === true ? '' : String(line.value);
  };
  try {
    const answer = (await ask(`run one? the number, or Enter for none: `)).trim();
    if (answer === '') return 0;
    const pick = picks[Number(answer) - 1];
    if (!/^\d+$/.test(answer) || pick === undefined)
      throw new Refused(`there is no command ${answer} to run: type nemia decide again, and a number of the list`);
    if ('typed' in pick) {
      io.output.write(`not run here, yours to type: ${pick.typed}\n`);
      return 0;
    }
    const acts = [];
    for (const act of pick.acts) acts.push(await filled(act, ask));
    const confirmed = acts.filter((act) => act.confirmed).map(({ line }) => line);
    if (confirmed.length && !/^y(es)?$/i.test((await ask(`run ${confirmed.join(', then ')}? yes or no: `)).trim())) return 0;
    let code = 0;
    for (const { argv } of acts) {
      code = await io.run(argv);
      if (code !== 0) return code;
    }
    return code;
  } finally {
    prompt.close();
  }
}

/** The process's own terminal, and the client run on a command line. */
const terminal = (run: DecideIo['run']) => ({
  input: process.stdin,
  output: process.stdout,
  interactive: process.stdin.isTTY === true && process.stdout.isTTY === true,
  run,
});

/**
 * `nemia decide <args>`: the screen of a run's decision, asked of the store `env` names, then, at a terminal, the command a person picks
 * run. Answers its exit code.
 * @param args The words typed after `decide`: the run's id, and `--sensitive <globs>`.
 * @param run Runs the command a person picks, given its words, and answers its exit code.
 * @param io Where the screen is written and the pick read, and whether that is a terminal: this process's own where it is left out.
 * @param env The environment read for the context in use, the store and the token.
 */
export async function decide(
  args: readonly string[],
  run: DecideIo['run'],
  io: DecideIo = terminal(run),
  env: NodeJS.ProcessEnv = process.env,
) {
  const typed = typedOf(DECIDE_WORDS, args, (text) => io.output.write(text));
  if (typed === undefined) return 0;
  const runId = String(typed.runId);
  const sensitive = textArg(typed, 'sensitive');
  const decision = await asked(
    'decide',
    (client) => client.runs.decision({ params: { runId }, query: { diffs: '*', ...(sensitive === undefined ? {} : { sensitive }) } }),
    env,
  );
  for (const line of decisionLines(runId, decision)) io.output.write(`${line}\n`);
  const picks = picksOf(decision);
  return io.interactive && picks.length ? picked(picks, io) : 0;
}
