/**
 * What `nemia get runs` and `nemia decide` say of a run's routing (`routedRows`): a node off the route `skipped (<condition>: <route>)`, a
 * workflow node `sent → <run>`, a node that sent nothing a sentence saying so (`SENT_NONE`), a condition never filed its route, and the
 * line that routes it by hand. Pure.
 */
import { conditionOf, routeWords, type StepSpec } from '../../step/step.ts';
import type { Closeout } from '../../closeout/index.ts';
import type { Run, StepStatus } from '../../record/record.ts';
import type { AssessRead } from '../../tick/assess.ts';
import { codedStep, REASON_OF, type CodedStep } from '../../phase/phase.ts';
import { stepMeaningOf } from '../../step-meaning/step-meaning.ts';
import { answeredRoute, personRouted, runWords } from './routed-words.ts';
import { stepRoute, type RouteBefore, type StepRouteSaid } from './step-route.ts';

/** A step's row as the routing words it: what to say, its code, and the line that routes a condition by hand. */
/** A routed step's row: its whole line, or (`besides`) words said after the line its own work gives, as a gate's proposed route. */
export type RoutedRow = (CodedStep & { message: string; note?: string }) | { besides: string };

/**
 * The line a person types to route a condition by hand.
 * @param run The run, named by its id in the line.
 * @param condition The condition to route: its name and the routes it declares.
 */
export const routeLine = (run: Pick<Run, 'id'>, condition: StepSpec) =>
  `nemia route ${run.id} ${condition.name} <${routeWords(condition).join('|')}>`;

/** The condition a skipped node is off the route of: the one whose routes start it, or a condition before it. */
const conditionBefore = (step: StepSpec, steps: readonly StepSpec[]) =>
  conditionOf(step, steps) ?? steps.find((s) => step.after.includes(s.name) && s.routes !== undefined);

/** What `routedRows` reads of a listing (`ListingInput`): the run, its steps, and each step's closeout as the list is given it. */
export type RoutedInput = {
  readonly steps: readonly StepSpec[];
  readonly run: Run;
  readonly closeoutOf: (step: string) => Closeout | { error: string } | undefined;
};

/** A listing's closeouts as the routing reads them: one nobody can read is none. */
const readableOf = (input: RoutedInput) => (name: string) => {
  const c = input.closeoutOf(name);
  return c && !('error' in c) ? c : undefined;
};

/**
 * Every step's word on this pass (`runWords`), off the run's one read: its readers as the pass made them (`readersOf`).
 * @param read The run's one read: its steps, the run, and its readers as the pass made them.
 */
export const listedWords = (read: Pick<AssessRead, 'steps' | 'run' | 'phaseOf' | 'signedOff' | 'asked' | 'spendOf' | 'verdictOf'>) =>
  runWords(read.steps, read.run, read.phaseOf, read.signedOff, read.asked, read.spendOf, read.verdictOf);

/**
 * What each step says of the run's routing as data (`stepRoute`), by name: the route a condition took or proposes, and the condition that
 * passed a node by. A step that says nothing of it has no entry. The rows' sentences are worded from it (`routedRows`).
 * @param input What it reads of the listing: the run, its steps, and each step's closeout as the list is given it.
 * @param words Every step's word on this pass (`runWords`), judged once by the caller.
 */
export function routesSaid(input: RoutedInput, words: ReadonlyMap<string, StepStatus>) {
  const { steps, run } = input;
  const closeoutOf = readableOf(input);
  const wordOf = (name: string) => words.get(name) ?? 'pending';
  const answerOf = (condition: StepSpec) => {
    const said = answeredRoute(condition, run, closeoutOf, wordOf, steps);
    return said?.kind === 'route' ? { route: said.route, by: said.by } : null;
  };
  const beforeOf = (step: StepSpec) => {
    const condition = conditionBefore(step, steps);
    const answer = condition === undefined ? null : answerOf(condition);
    return (
      condition === undefined || answer === null ? null : { condition: condition.name, route: answer.route }
    ) satisfies RouteBefore | null;
  };
  const said = new Map<string, StepRouteSaid>();
  if (!steps.some((s) => s.routes !== undefined)) return said;
  for (const step of steps) {
    const route = stepRoute({
      word: wordOf(step.name),
      answer: step.routes === undefined ? null : answerOf(step),
      before: beforeOf(step),
    });
    if (route !== null) said.set(step.name, route);
  }
  return said;
}

/**
 * The rows the routing words for a run's steps never filed, by name: every other step reads as its own work says. A skipped node says the
 * condition and the route taken; a sent node its card; a condition never filed (a table, or one a person routed) the route it answers, or
 * that its table answers none, with the line that routes it by hand while no node after it is filed; a filed condition that stopped on no
 * route of its own (`blocked`, `unsigned`) that line too, and one a person routed its route.
 *
 * @param input What the rows read of the listing: the run, its steps, and each step's closeout as the list is given it.
 * @param words Every step's word on this pass (`runWords`), judged once by the caller (`listing`, or `listedWords` off the run's read).
 * @param said What each step says of the routing as data (`routesSaid`), where the caller has it already.
 */
export function routedRows(input: RoutedInput, words: ReadonlyMap<string, StepStatus>, said = routesSaid(input, words)) {
  const { steps, run } = input;
  const rows = new Map<string, RoutedRow>();
  if (!steps.some((s) => s.routes !== undefined || s.workflow !== undefined)) return rows;
  const closeoutOf = readableOf(input);
  const wordOf = (name: string) => words.get(name) ?? 'pending';
  const routeOf = (condition: StepSpec) => {
    const answer = answeredRoute(condition, run, closeoutOf, wordOf, steps);
    return answer?.kind === 'route' ? answer.route : undefined;
  };
  const needsOf = (name: string) => closeoutOf(name)?.needs ?? undefined;
  for (const step of steps) {
    const row = rowOf(step, steps, run, wordOf(step.name), { routeOf, needsOf, said: said.get(step.name) });
    if (row) rows.set(step.name, row);
  }
  return rows;
}

/**
 * What a row reads of the pass beyond a step's word: the route each condition answers, what a step that signed off blocked needs, and what
 * the step says of the routing as data (`said`).
 */
type RowReads = {
  readonly routeOf: (condition: StepSpec) => string | undefined;
  readonly needsOf: (step: string) => string | undefined;
  readonly said: StepRouteSaid | undefined;
};

/** What a node sent, named: its run, each run of its parts, or its card. */
const sentTo = (sent: { run: string } | { runs: readonly { run: string }[] } | { card: string } | { cards: readonly { card: string }[] }) =>
  'run' in sent
    ? sent.run
    : 'runs' in sent
      ? sent.runs.map((r) => r.run).join(', ')
      : 'cards' in sent
        ? sent.cards.map((c) => c.card).join(', ')
        : sent.card;

/** What a node that ran and sent nothing says: a card node of an empty list, and a workflow node of a list of no parts. */
export const SENT_NONE = { cards: 'This step filed no card.', runs: 'This step started no run.' } as const;

/** What a node that sent says: what it sent, or, of an empty list, that it filed no card or started no run. */
const sentLine = (sent: Parameters<typeof sentTo>[0]) => {
  if ('cards' in sent && sent.cards.length === 0) return SENT_NONE.cards;
  if ('runs' in sent && sent.runs.length === 0) return SENT_NONE.runs;
  return `sent → ${sentTo(sent)}`;
};

/** The row of a node that sent, was refused or was skipped; undefined for any other step. */
function nodeRow(step: StepSpec, record: Run['steps'][string] | undefined, word: StepStatus, { said }: RowReads) {
  if (stepMeaningOf(word).cardFiled && record?.sent) return { message: sentLine(record.sent), ...codedStep(REASON_OF.sent) };
  if (record?.refused && step.workflow !== undefined) return { besides: record.refused.message };
  if (stepMeaningOf(word).follows !== 'passes') return undefined;
  return {
    message: said?.kind === 'skipped' ? `skipped (${said.condition}: ${said.route})` : 'skipped',
    ...codedStep(REASON_OF.skipped),
  };
}

/** One step's routed row, off its word on the pass and the route each condition answers; undefined where its own work says it. */
function rowOf(step: StepSpec, steps: readonly StepSpec[], run: Run, word: StepStatus, reads: RowReads) {
  const record = run.steps[step.name];
  const own = nodeRow(step, record, word, reads);
  if (own !== undefined) return own;
  if (step.routes === undefined) return undefined;
  const settled = steps.some((s) => s.after.includes(step.name) && Boolean(run.steps[s.name]?.taskId || run.steps[s.name]?.sent));
  const offer = settled ? {} : { note: `route it by hand: ${routeLine(run, step)}` };
  if (record?.taskId) return filedRow(step, run, word, reads, offer);
  if (stepMeaningOf(word).closeoutRefused)
    return { message: 'unsigned: its table answers no route', ...codedStep(REASON_OF.unsigned), ...offer };
  if (reads.said?.kind === 'proposes') return { besides: `proposes ${reads.said.route}` };
  const route = reads.routeOf(step);
  if (route === undefined) return undefined;
  return { message: `routed: ${route}`, ...codedStep(REASON_OF[word]), ...offer };
}

/**
 * A filed condition's row: one that stopped on no route of its own (`blocked`, a script's unsure answer; `unsigned`) says so with the line
 * that routes it by hand while no node after it is filed, and one a person routed says the route; undefined where its own work says it.
 */
function filedRow(step: StepSpec, run: Run, word: StepStatus, reads: RowReads, offer: { note?: string }) {
  if (stepMeaningOf(word).asks) {
    const needs = reads.needsOf(step.name);
    return { message: needs ? `blocked: ${needs}` : 'blocked', ...codedStep(REASON_OF.blocked), ...offer };
  }
  if (stepMeaningOf(word).closeoutRefused)
    return { message: 'unsigned: it answered no route of its own', ...codedStep(REASON_OF.unsigned), ...offer };
  const route = reads.routeOf(step);
  return stepMeaningOf(word).onItsWord && route !== undefined && personRouted(step, run)
    ? { message: `routed: ${route}`, ...codedStep(REASON_OF.unverified), ...offer }
    : undefined;
}
