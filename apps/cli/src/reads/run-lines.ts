/**
 * The lines `nemia get runs <run>` prints of one run, off the `Run` the api answers (`GET /api/runs/:name`), in the words its status
 * already carries: its head line — its name, its brief's first line, whether it was called off, what it cost and the labels asked — then
 * a step a line, its word, its cost, its branch and its note, with the command that writes a condition it waits on where that is offered
 * and its sign-off line under it where its current try has one, under them what the run holds on the disk, and what it asks of a person:
 * what to decide, the steps that wait on you, a run waited on that never succeeds, a hold and what lifts it, and where its work ended up.
 * Pure.
 */
import {
  type Blocker,
  byHandWords,
  filesWords,
  foldersWords,
  headline,
  type Run,
  type RunStepStatus,
  type Storage,
  STORAGE_LEAVES_OUT,
  type TableAsked,
  waitingBesides,
  workLeftWords,
} from 'objects';

/** How much of a brief's first line the head line shows. */
const BRIEF_WIDTH = 56;

/** The width a step's name is padded to. */
const NAME_WIDTH = 14;

/** How far a step's sign-off line is indented: under the step's word. */
const SIGN_OFF_INDENT = 3 + NAME_WIDTH + 1;

/** The least width a step's word is padded to. */
const WORD_WIDTH = 20;

/** The engine's bare word for a session that waits on its harness, which a step's `waitingFor` words. */
const NEEDS_HUMAN = 'needs-human';

/** A step's word as its line shows it: a session that awaits an answer says what it waits for. */
const stepWordOf = (step: RunStepStatus) =>
  step.reason === 'AwaitingAnswer' && step.via === 'session' && step.waitingFor ? `${NEEDS_HUMAN}: ${step.waitingFor.words}` : step.message;

/** What a step at work runs on, `on v1.2.0, codex 0.200.0`, off its latest attempt while that has not ended; none else. */
const ranOnOf = ({ attempts: { latest } }: RunStepStatus) => {
  if (latest === null || latest.ended !== null) return undefined;
  const said = [
    ...(latest.release === null ? [] : [latest.release.kind === 'install' ? latest.release.tag : 'checkout']),
    ...(latest.harness === null ? [] : [`${latest.harness.name} ${latest.harness.version}`]),
  ];
  return said.length ? `on ${said.join(', ')}` : undefined;
};

/** Whether a step waits on a condition, which its `now` then says. */
const awaits = ({ reason }: RunStepStatus) => reason === 'Checking' || reason === 'AwaitingCondition';

/** The conditions a waiting step offers to have written by hand, a line each: why, then the command. */
const byHandLines = (step: RunStepStatus) =>
  (step.checks ?? (step.check ? [step.check] : [])).flatMap(({ condition }) =>
    condition?.byHand === undefined ? [] : [`by hand, ${byHandWords(condition.byHand)}: ${condition.byHand.command}`],
  );

/** An instant of the api's as a line says it, to the minute, in UTC. */
const dateOf = (at: string) => `${at.slice(0, 16).replace('T', ' ')} UTC`;

/**
 * A step's note: its own, the condition it waits on, how many questions its closeout asks, what it runs on, what its try was denied and
 * what it left in its work folder; none where it has none.
 */
const noteOf = (step: RunStepStatus) =>
  [
    step.note,
    awaits(step) ? step.now : '',
    step.asks ? `asks ${step.asks} question${step.asks === 1 ? '' : 's'}` : '',
    ranOnOf(step),
    step.denied?.words,
    step.workLeft && workLeftWords(step.workLeft, step.workLeft.goesAt && dateOf(step.workLeft.goesAt)),
  ]
    .filter(Boolean)
    .join(' · ') || undefined;

/**
 * What files and folders come to on the disk, in one line: those handed over, those left behind and those a person handed, where there are.
 */
export const storageLine = ({ products, byproducts, uploads }: Storage) =>
  [
    `on disk: ${filesWords(products)} handed over`,
    `${foldersWords(byproducts)} left behind`,
    ...(uploads.count === 0 ? [] : [`${foldersWords(uploads)} handed in`]),
  ].join(', ') + `. ${STORAGE_LEAVES_OUT}`;

/** Whether nothing of a run is on the disk, neither a file nor a folder: its line is then left out. */
const holdsNothing = ({ products, byproducts, uploads }: Storage) => products.count + byproducts.count + uploads.count === 0;

/** The labels asked beside the head line: the whole map with `--show-labels`, and each `-L <key>`'s value, `<none>` where unset. */
const labelsOf = (labels: Readonly<Record<string, string>>, asked: TableAsked) => {
  const keys = Object.keys(labels).sort();
  const all = keys.length === 0 ? '<none>' : keys.map((key) => `${key}=${labels[key] ?? ''}`).join(',');
  return `${asked.showLabels ? `  labels: ${all}` : ''}${asked.columns.map((key) => `  ${key}: ${labels[key] ?? '<none>'}`).join('')}`;
};

/** Why what a run waits on never comes without a person, in one line. */
const whyOf = ({ word, blockers }: { readonly word: string; readonly blockers: readonly Blocker[] }) =>
  blockers.map(({ message }) => message).join(' ') || word;

/** What the run asks of a person, a line each: what to decide, the steps that wait on you, a wait or a hold, and its result. */
const asksLines = ({ metadata: { name }, status }: Run) => {
  const { toDecide, waiting, holding, result = [] } = status;
  const words = waitingBesides(status);
  const lifting = holding !== null && holding.runs.length > 0 && holding.runs.every((r) => r.released);
  const held =
    holding === null
      ? []
      : [
          `   → ${holding.word}${holding.waitingOnYou ? `: ${whyOf(holding)}  —  nemia decide ${name}` : lifting ? '' : `  —  nemia hold ${name} --off lifts it`}`,
        ];
  return [
    ...(toDecide ? [`   → to decide: ${toDecide.said}`] : []),
    ...(words.length ? [`   → waiting on you: ${words.join(', ')}  —  nemia decide ${name}`] : []),
    ...(waiting?.waitingOnYou ? [`   → waiting on you: ${whyOf(waiting)}  —  nemia decide ${name}`] : []),
    ...held,
    ...(result.length ? [`   → result: ${result.join(', ')}  —  nemia decide ${name}`] : []),
  ];
};

/**
 * The lines of `run`, its head line ending on the labels `asked` names.
 * @param run The run as the api serves it.
 * @param asked How the table is asked to print: wide, with its labels, or a column per label.
 */
export function runLines(run: Run, asked: TableAsked) {
  const { status } = run;
  const calledOff = `${status.cancelledAt ? '  (cancelled)' : ''}${status.pruned ? '  (pruned)' : ''}`;
  const cost = status.cost ? `  ${status.cost.said}` : '';
  const head = `${run.metadata.name}  ${headline(run.spec.brief).slice(0, BRIEF_WIDTH)}${calledOff}${cost}${labelsOf(run.metadata.labels, asked)}`;
  const said = status.steps.map((step) => ({ step, word: `${stepWordOf(step)}${step.spent ? `  ${step.spent.said}` : ''}` }));
  const width = Math.max(WORD_WIDTH, ...said.map(({ word }) => word.length));
  return [
    head,
    ...said.flatMap(({ step, word }) => {
      const note = noteOf(step);
      const line = `   ${step.name.padEnd(NAME_WIDTH)} ${word.padEnd(width)} ${step.branch ?? ''}${note ? `  · ${note}` : ''}`;
      const signedOff = step.current?.summary;
      const under = [...byHandLines(step), ...(signedOff ? [signedOff] : [])];
      return [line, ...under.map((words) => `${' '.repeat(SIGN_OFF_INDENT)}${words}`)];
    }),
    ...(status.storage === undefined || holdsNothing(status.storage) ? [] : [`   ${storageLine(status.storage)}`]),
    ...asksLines(run),
  ];
}
