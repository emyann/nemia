/**
 * `nemia decide <run>`, a verb of the client's own (the untangle intent's Q14): the run's decision read from the api
 * (`GET /api/runs/:runId/decision`, `objects`' `RunDecision`, the one read model the board reads too) and its screen printed — what it
 * waits on, or what it produced: the over-budget line, what each branch touched, the lesson, the check-affecting diffs in full, what each
 * step consumed, where each branch stands, the collisions, the questions each step waiting on you asks, numbered as `--answer` names them,
 * and the commands it leaves a person, numbered. At a terminal it then asks which
 * to run: a `nemia` command is run as this client runs that verb, the words a placeholder holds (`"<objection>"`) asked first; a `git`
 * command is printed and never run. Off a terminal it prints and runs nothing.
 *
 * `--local` is refused by the route, as for every command; `--sensitive <globs>` is sent as the read's `?sensitive=`. It prints the diffs
 * the decision shows in full, so it asks for them whole (`?diffs=*`): the api answers none whole unless asked.
 */
import readline from 'node:readline';
import type { DecideCommand, Decidable, DecisionQuestion, RunDecision } from 'objects';
import { Refused } from '../refused.ts';
import { asked } from '../objects.ts';

/** `nemia decide`'s help. */
const DECIDE_HELP = `nemia decide <runId>

What the run produced, and the choice it leaves you, as the api reads it (GET /api/runs/<runId>/decision):
what it waits on, or the branches it touched, the lesson, the check-affecting diffs in full, what each
step consumed, the skills its sessions loaded and the skills the brief names that none did, where each branch stands against the base, the collisions with other runs, the
questions each step waiting on you asks, numbered as --answer <n>=<letter> names them, and the
commands left to you, numbered. At a terminal it asks which to run: a nemia command runs as you would
type it, its placeholders asked first; a git command is printed and never run.

A step's closeout is \`nemia step <runId> <step>\`; its steps and waits, \`nemia get runs <runId>\`.`;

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
      ...(c.message === null ? [] : [`      cannot apply as it stands: ${c.message}`]),
    ]),
  ]);

/** A command as offered: its number, its label, the line, and the sentence it ends with. */
const offered = (c: DecideCommand, at: number) => `${at + 1}. ${c.label}: ${c.command}${c.said !== null ? `  — ${c.said}` : ''}`;

/**
 * The screen of `decision`, run `runId`'s: every line, each but the head indented.
 * @param runId The run's id, the screen's head.
 * @param decision The run's decision as the api answers it.
 */
export function decisionLines(runId: string, decision: RunDecision) {
  const body = (lines: readonly string[]) => [runId, '', ...lines.map((line) => (line === '' ? '' : `  ${line}`))];
  if ('waiting' in decision)
    return body([
      decision.waiting.word,
      decision.waiting.advice,
      ...(decision.holding ? [`${decision.holding.word} as well — ${decision.holding.advice}`] : []),
    ]);
  if ('holding' in decision) return body([decision.holding.word, decision.holding.advice]);
  if ('running' in decision)
    return body([
      ...(decision.held ? [`held at the cap on runs in flight: ${decision.held.inFlight} in flight of ${decision.held.cap}`] : []),
      'still running — nothing to decide yet',
    ]);
  if ('nothing' in decision) return body([decision.nothing]);
  const d = decision;
  const sections = [
    d.overBudget !== null ? [d.overBudget] : [],
    touchedLines(d),
    [`lesson  ${d.lesson.said}`],
    inFullLines(d),
    usedLines(d),
    skillLines(d),
    standingLines(d),
    collisionLines(d),
    questionLines(d),
    changeLines(d, runId),
    d.commands.map(offered),
  ].filter((lines) => lines.length);
  return body(sections.flatMap((lines, at) => (at === 0 ? lines : ['', ...lines])));
}

/**
 * The words of a command line as a shell would read them: split on spaces, a double-quoted stretch one word without its quotes.
 * @param line The command line as offered.
 */
const wordsOf = (line: string) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? '');

/** The placeholders a command line holds, `<objection>` and its like, each once, in order. */
const placeholdersOf = (line: string) => [...new Set([...line.matchAll(/<([^<>]+)>/g)].map((m) => m[1] ?? ''))];

/**
 * The commands of `decision` a person may pick, asked at a terminal: the one picked run as this client runs it, its placeholders asked
 * first; a `git` command printed, never run. Answers the exit code of the command run, 0 where none is.
 */
async function picked(commands: readonly DecideCommand[], io: DecideIo) {
  const prompt = readline.createInterface({ input: io.input, terminal: false });
  const lines = prompt[Symbol.asyncIterator]();
  const question = async (words: string) => {
    io.output.write(words);
    const line = await lines.next();
    return line.done === true ? '' : String(line.value);
  };
  try {
    const answer = (await question(`run one? the number, or Enter for none: `)).trim();
    if (answer === '') return 0;
    const command = commands[Number(answer) - 1];
    if (!/^\d+$/.test(answer) || command === undefined)
      throw new Refused(`there is no command ${answer} to run: type nemia decide again, and a number of the list`);
    if (!command.command.startsWith('nemia ')) {
      io.output.write(`not run here, yours to type: ${command.command}\n`);
      return 0;
    }
    let line = command.command;
    for (const name of placeholdersOf(line)) {
      const words = (await question(`${name}: `)).trim();
      if (words === '')
        throw new Refused(`the command needs its ${name}: type nemia decide again and say it, or type the command yourself`);
      line = line.split(`<${name}>`).join(words.replaceAll('"', "'"));
    }
    return io.run(wordsOf(line).slice(1));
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
 * `--sensitive <globs>` (or `--sensitive=<globs>`) taken out of `args`, once, its comma-separated globs sent as the read's `?sensitive=`;
 * refused given twice or with no glob, before any run is read.
 */
function sensitiveOf(args: readonly string[]) {
  const rest: string[] = [];
  let sensitive: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    const given = arg === '--sensitive' ? args[++i] : arg.startsWith('--sensitive=') ? arg.slice('--sensitive='.length) : null;
    if (given === null) {
      rest.push(arg);
      continue;
    }
    if (sensitive !== undefined) throw new Refused('nemia decide takes --sensitive once: give every glob in it, comma-separated');
    if (given === undefined || given.startsWith('-') || given.split(',').every((glob) => glob.trim() === ''))
      throw new Refused('nemia decide --sensitive takes its globs, comma-separated: nemia decide <runId> --sensitive "src/**,*.json"');
    sensitive = given;
  }
  return sensitive === undefined ? { rest } : { rest, sensitive };
}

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
  if (args.includes('--help')) {
    io.output.write(`${DECIDE_HELP}\n`);
    return 0;
  }
  const { rest, sensitive } = sensitiveOf(args);
  const [runId, ...more] = rest;
  if (runId === undefined || runId === '' || runId.startsWith('-') || more.length)
    throw new Refused(`nemia decide takes the run alone, and --sensitive <globs>: nemia decide <runId> (nemia decide --help)`);
  const decision = await asked(
    'decide',
    (client) => client.runs.decision({ params: { runId }, query: { diffs: '*', ...(sensitive === undefined ? {} : { sensitive }) } }),
    env,
  );
  for (const line of decisionLines(runId, decision)) io.output.write(`${line}\n`);
  const commands = 'commands' in decision ? decision.commands : [];
  return io.interactive && commands.length ? picked(commands, io) : 0;
}
