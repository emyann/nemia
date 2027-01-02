/**
 * `nemia step <run> <step> [--try <n>] [--include <parts>] [--keys <names>] [--fields <names>] [--body-from <n>] [--body-limit <n>]
 * [--json]`, its words parsed against `objects`' `STEP_WORDS`, read from the api through the objects' client (`GET
 * /api/runs/:runId/steps/:step`). Bare, it prints what a try of the step signed off with, and the answers it was given at a gate that
 * lists files — the one `--try` names, else its latest, the last of its tries — a field a line (`closeoutPrinted`). With `--include`,
 * `--keys` or `--json` it prints the parts named (the tries where none) as YAML, or as JSON, the closeout's fields `--fields` names whole
 * and the page of its body `--body-from` and `--body-limit` ask, or the keys `--keys` names alone; the bare command prints every field
 * and the body whole already, and refuses those.
 *
 * The api answers a closeout's short output fields and a page of its body unless asked for more: the bare command prints it whole, so it
 * asks every field (`fields=*`) and the files it handed on (`artifacts`), and reads the body on from each page's `bodyNext` until none is
 * left (`whole`), of the one try it prints: the latest is found off the tries' summaries, each asked as the api keeps it by default, so a
 * step of many tries is never asked whole.
 */
import { Effect } from 'effect';
import { actorWords, type Args, BODY_PAGE, decidedWords, type FilesAnswered, type StepCloseout, type StepTry, wholeOf } from 'objects';
import { Refused } from '../client.ts';
import { answered } from '../commands/answer.ts';
import { switchArg, textArg } from '../commands/requests.ts';
import { asked, type ObjectsClient } from '../objects.ts';
import { fileLines } from './file-lines.ts';

/** A field's value on one line: a string as it is, anything else as JSON. */
const valueLine = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/**
 * A closeout as a person reads it at the command line: its outcome and summary, the question a blocked step asks (`needs`), its body, the
 * files it handed on, each with why and its before, the values, the fields its workflow asked for (`output`), each reply to a finding
 * with its why under it, and what it left out or was refused.
 */
const closeoutLines = (n: number, c: StepCloseout) => [
  `try ${n}: ${c.outcome}: ${c.summary}`,
  ...(c.needs ? [`needs: ${c.needs}`] : []),
  ...(c.body && c.body !== c.summary ? ['', c.body] : []),
  ...(c.artifacts.length ? ['', 'artifacts:', ...fileLines(c.artifacts).map((line) => `  ${line}`)] : []),
  ...(c.values.length ? ['', 'values:', ...c.values.map((v) => `  ${v.name}: ${v.value}`)] : []),
  ...(Object.keys(c.output).length ? ['', 'output:', ...Object.entries(c.output).map(([k, v]) => `  ${k}: ${valueLine(v)}`)] : []),
  ...(c.questions.length ? ['', `questions: ${c.questions.flatMap((q) => q.questions.map((x) => x.title)).join(' · ')}`] : []),
  ...(c.replies?.length ? ['', 'replies:', ...c.replies.flatMap((r) => [`  ${r.answer}: ${r.finding}`, `    ${r.why}`])] : []),
  ...(c.missing.length ? ['', `missing: ${c.missing.join(', ')}`] : []),
  ...(c.refused.length ? ['', 'refused:', ...c.refused.map((r) => `  ${r}`)] : []),
];

/** An answer the try was given at a gate that lists files: when, by whom and whose decision, its words, and a line a file. */
const answerLines = ({ at, actor, decided, message, items }: FilesAnswered) => [
  '',
  `files answered at ${at}${actor === undefined ? '' : ` by ${actorWords(actor)}`} · ${decidedWords(decided)}:`,
  ...(message === undefined ? [] : [`  ${message}`]),
  ...items.map(
    (f) => `  ${f.answer === 'accept' ? 'accepted' : 'declined'}  ${f.change}  ${f.path}${f.message === undefined ? '' : `: ${f.message}`}`,
  ),
];

/** What the command prints of a try. */
type Printed = Pick<StepTry, 'try' | 'closeout' | 'unreadable' | 'filesAnswered'>;

/**
 * What the command prints of a try: its closeout, or that it has none yet, or why it does not read; then each answer it was given at a gate
 * that lists files.
 * @param step The step's name, said where the try has no closeout to print.
 */
export const closeoutPrinted = ({ try: n, closeout, unreadable, filesAnswered = [] }: Printed, step: string) => [
  ...(closeout
    ? closeoutLines(n, closeout)
    : [`try ${n} of ${step}: ${unreadable ? `its closeout does not read: ${unreadable.error}` : 'no closeout yet'}`]),
  ...filesAnswered.flatMap(answerLines),
];

/** What a closeout is asked with to be read whole: every output field, and the body in pages of the most the api answers. */
const WHOLE = { fields: '*', bodyLimit: String(BODY_PAGE.most) } as const;

/**
 * The flags that narrow a closeout, or page the step's files, where the api's answer is printed as it is, each with the key it is asked by.
 */
const NARROWS = [
  { flag: '--fields', key: 'fields' },
  { flag: '--body-from', key: 'bodyFrom' },
  { flag: '--body-limit', key: 'bodyLimit' },
  { flag: '--files-from', key: 'filesFrom' },
  { flag: '--files-limit', key: 'filesLimit' },
] as const;

/** The one try of the step, its closeout asked as `query` says, as the `tries` part holds it. */
const tryRead = (client: ObjectsClient, runId: string, step: string, tryNo: string, query: Record<string, string>) =>
  Effect.map(
    client.steps.step({ params: { runId, step }, query: { try: tryNo, include: 'tries,artifacts', ...query } }),
    (read) => wholeOf(read).tries?.[0],
  );

/** `read` with its closeout's body whole: each page after the first read from the `bodyNext` the page before answered. */
const whole = (client: ObjectsClient, runId: string, step: string, read: StepTry) =>
  Effect.gen(function* () {
    let closeout = read.closeout;
    while (closeout?.bodyNext !== undefined) {
      const { bodyNext: from, ...had } = closeout;
      const page = (yield* tryRead(client, runId, step, String(read.try), { ...WHOLE, bodyFrom: String(from) }))?.closeout ?? null;
      if (page === null) break;
      closeout = {
        ...had,
        body: `${had.body ?? ''}${page.body ?? ''}`,
        ...(page.bodyNext !== undefined && page.bodyNext > from ? { bodyNext: page.bodyNext } : {}),
      };
    }
    return { ...read, closeout };
  });

/**
 * Prints what the try of the step `args` names signed off with, its latest where no `--try` is given, or the parts `--include` names;
 * answers 0.
 * @param args The command's words as parsed against `STEP_WORDS`: the run, the step, and its flags.
 */
export async function step(args: Args) {
  const runId = textArg(args, 'runId') ?? '';
  const name = textArg(args, 'step') ?? '';
  const tryNo = textArg(args, 'try');
  const include = textArg(args, 'include');
  const narrowed = NARROWS.flatMap(({ flag, key }) => {
    const value = textArg(args, key);
    return value === undefined ? [] : [{ flag, key, value }];
  });
  const keys = textArg(args, 'keys');
  if (include !== undefined || keys !== undefined || switchArg(args, 'json'))
    return answered('step', args, (c) =>
      c.steps.step({
        params: { runId, step: name },
        query: {
          ...(tryNo === undefined ? {} : { try: tryNo }),
          ...(include === undefined ? {} : { include }),
          ...(keys === undefined ? {} : { keys }),
          ...Object.fromEntries(narrowed.map(({ key, value }) => [key, value])),
        },
      }),
    );
  const [narrow] = narrowed;
  if (narrow !== undefined)
    throw new Refused(
      `nemia step prints the closeout whole without --json: drop ${narrow.flag}, or type \`nemia step ${runId} ${name} ${narrow.key.startsWith('files') ? '--include files ' : ''}${narrow.flag} ${narrow.value} --json\``,
    );
  const read = await asked('step', (client) =>
    Effect.flatMap(
      tryNo !== undefined
        ? Effect.succeed(tryNo)
        : Effect.map(client.steps.step({ params: { runId, step: name }, query: {} }), (read) =>
            wholeOf(read).tries?.at(-1)?.try.toString(),
          ),
      (n) =>
        n === undefined
          ? Effect.succeed(undefined)
          : Effect.flatMap(tryRead(client, runId, name, n, WHOLE), (first) =>
              first === undefined ? Effect.succeed(undefined) : whole(client, runId, name, first),
            ),
    ),
  );
  if (read === undefined)
    throw new Refused(
      `Step ${name} of run ${runId} has no try : it has no try yet. Type \`nemia step ${runId} ${name} --try <n>\` with one of them.`,
    );
  for (const line of closeoutPrinted(read, name)) process.stdout.write(`${line}\n`);
  return 0;
}
