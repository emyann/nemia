/**
 * What a run's page says of the run at one height, decided here and drawn by components/run: where the result line takes its words
 * (`resultSourceOf`), which nodes get a row and which fold (`rowsOf`), what a row's fact says (`factOf`), whether it shows its spend
 * (`spendShown`) and what Took names (`tookOf`), each proved by `contracts/run-overview.contract.ts`; and the adapters that read a
 * `RunDetail` into what those take, the sums the panel at rest draws, and the words an address in a sentence is cut into. Pure, and never
 * read from a workflow's or a step's name.
 */
import type {
  FactNode,
  FactOf,
  ResultNode,
  ResultSourceOf,
  RowNode,
  RowsOf,
  SpendShown,
  TookOf,
} from '../../contracts/run-overview.contract.ts';
import { routedOf } from './routing.ts';
import type { RunDetail, StepView } from './runView.ts';
import { standsOf } from './runResult.ts';
import { stepState } from './status.ts';

const FOLD_AT_LEAST = 2;
const SPEND_SHOWN_TENTHS = 7;
const TOOK_NAMES_FROM_MS = 60_000;

const metIn = (n: ResultNode) => n.met.length > 0;
const madeIn = (n: ResultNode) => n.made !== null;
const routedIn = (n: ResultNode) => n.routed !== null;
const idle = (n: RowNode) => !n.session && !n.waits && !n.sent && !n.answered;

/**
 * Where the result line takes its words: the met conditions of the last wait that has any, else the nodes that sent with the last that
 * made, else the last that made with the last route, else nothing.
 * @param nodes The run's nodes in its order, as `resultNodesOf` reads them.
 */
export const resultSourceOf: ResultSourceOf = (nodes) => {
  const wait = nodes.filter(metIn).at(-1);
  if (wait) return { kind: 'met', step: wait.name, conditions: wait.met };
  const sent = nodes.filter((n) => n.sent);
  const made = nodes.filter(madeIn).at(-1);
  if (sent.length > 0) return { kind: 'sent', steps: sent.map((n) => n.name), made: made?.name ?? null };
  if (made) return { kind: 'made', step: made.name, route: nodes.filter(routedIn).at(-1)?.name ?? null };
  return { kind: 'nothing' };
};

/**
 * The step list: the idle nodes fold into one line where two or more stand, every other node has a row.
 * @param nodes The run's nodes in its order, as `rowNodesOf` reads them.
 */
export const rowsOf: RowsOf = (nodes) => {
  const idles = nodes.filter(idle).map((n) => n.name);
  const folded = idles.length >= FOLD_AT_LEAST ? idles : [];
  return { rows: nodes.filter((n) => !folded.includes(n.name)).map((n) => n.name), folded };
};

/**
 * What a row's fact says: skipped, what it sent, the route it took, the conditions it met, the thing it made, else its state.
 * @param node The node as its row reads it, as `factNodeOf` reads it.
 */
export const factOf: FactOf = (node) => {
  if (node.skipped) return 'skipped';
  if (node.sent !== null) return 'sent';
  if (node.routed !== null) return 'routed';
  if (node.met > 0) return 'waited';
  if (node.made !== null) return 'made';
  return 'state';
};

/**
 * Whether a row shows its spend: exactly where it reached about 70% of a cap above nothing.
 * @param spentCents What the step's tries cost, in whole cents.
 * @param capCents The step's cap in whole cents, null where it has none.
 */
export const spendShown: SpendShown = (spentCents, capCents) =>
  capCents !== null && capCents > 0 && spentCents * 10 >= capCents * SPEND_SHOWN_TENTHS;

/**
 * What Took names beside the wall time: the larger wait, the wait on a person where they are equal, once it lasted a minute.
 * @param clock The run's clock: its wall time and the waits on a person and on a slot, in ms.
 */
export const tookOf: TookOf = (clock) => {
  if (clock.personMs < TOOK_NAMES_FROM_MS && clock.slotMs < TOOK_NAMES_FROM_MS) return null;
  return clock.personMs >= clock.slotMs ? { on: 'person', ms: clock.personMs } : { on: 'slot', ms: clock.slotMs };
};

/** The state a step stands in on its run, as the page draws it. */
const stateOf = (run: RunDetail, step: StepView) => stepState(step, run.cancelledAt !== null, run.holding != null);

/** Whether the step is done: it stands as done where its state does. */
const doneIn = (run: RunDetail, step: StepView) => standsOf(stateOf(run, step)) === 'done';

/**
 * The conditions a wait node met, in the order its `waitsFor:` lists them: those whose last write is True with a sentence.
 * @param step The step, as the run's own view says it.
 */
function metOf(step: StepView) {
  return metConditions(step).map((c) => c.name);
}

/**
 * Each condition a wait node met with its sentence as its writer wrote it, in the order its `waitsFor:` lists them.
 * @param step The step, as the run's own view says it.
 */
export function metConditions(step: StepView) {
  const checks = step.checks ?? (step.check ? [step.check] : []);
  return (step.spec?.waitsFor ?? []).flatMap((name) => {
    const condition = checks.find((c) => c.condition?.name === name)?.condition;
    return condition?.status === 'True' && condition.message !== null && condition.message.length > 0
      ? [{ name, message: condition.message }]
      : [];
  });
}

/**
 * What was asked of the run: the first paragraph of its brief after the title line, on one line; null where the brief is its title alone.
 * @param brief The run's brief.
 */
export function askedOf(brief: string) {
  const lines = brief.split('\n').slice(1);
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first < 0) return null;
  const end = lines.findIndex((l, i) => i > first && l.trim() === '');
  return lines
    .slice(first, end < 0 ? undefined : end)
    .map((l) => l.trim())
    .join(' ');
}

/** The kind of what a step sent, null where it sent nothing. */
const sentKindOf = (step: StepView) => {
  const sent = step.sent;
  if (sent === undefined) return null;
  if ('runs' in sent) return 'runs' as const;
  if ('run' in sent) return 'run' as const;
  if ('cards' in sent) return 'cards' as const;
  return 'card' as const;
};

/**
 * The run's nodes as the result line reads them, in the run's order.
 * @param run The run's detail.
 */
export function resultNodesOf(run: RunDetail) {
  const kinds = new Set(run.graph.nodes.filter((n) => n.kind === 'condition').map((n) => n.name));
  return run.steps.map((step) => {
    const done = doneIn(run, step);
    const routed = routedOf(step.message);
    return {
      name: step.name,
      met: done ? metOf(step) : [],
      sent: step.sent !== undefined,
      made: done ? (step.spec?.produces ?? null) : null,
      routed: kinds.has(step.name) && routed?.kind === 'routed' ? step.name : null,
    } satisfies ResultNode;
  });
}

/**
 * The run's nodes as the step list reads them, in the run's order.
 * @param run The run's detail.
 */
export function rowNodesOf(run: RunDetail) {
  const apart = new Set(run.graph.nodes.filter((n) => n.kind !== 'step').map((n) => n.name));
  return run.steps.map(
    (step) =>
      ({
        name: step.name,
        session: !apart.has(step.name) || step.spec?.agent != null,
        waits: (step.spec?.waitsFor?.length ?? 0) > 0 || step.join !== undefined,
        sent: step.sent !== undefined,
        answered: step.gate?.approval != null,
      }) satisfies RowNode,
  );
}

/**
 * A step as its row's fact reads it.
 * @param run The run's detail.
 * @param step The step, as the run's own view says it.
 */
export function factNodeOf(run: RunDetail, step: StepView) {
  const state = stateOf(run, step);
  const routed = routedOf(step.message);
  return {
    skipped: state === 'skipped',
    sent: sentKindOf(step),
    routed: routed?.kind === 'routed' ? routed.route : null,
    met: metOf(step).length,
    made: doneIn(run, step) ? (step.spec?.produces ?? null) : null,
  } satisfies FactNode;
}

/**
 * The summed caps of the steps that have one, in dollars, null where no step has.
 * @param run The run's detail.
 */
export function costCaps(run: RunDetail) {
  const caps = run.steps.flatMap((s) => (s.budget ? [s.budget.usd] : []));
  return caps.length === 0 ? null : caps.reduce((a, b) => a + b, 0);
}

/** One folder of the diff: its path, how many files changed under it and the lines added and removed. */
type ChangedFolder = { readonly folder: string; readonly files: number; readonly added: number; readonly removed: number };

/**
 * A diff's files grouped by the first two segments of their folder, the largest group first, then by name.
 * @param files Each changed file with the lines added and removed.
 */
export function changedByFolder(files: ReadonlyArray<{ path: string; added: number; removed: number }>) {
  const groups = new Map<string, { files: number; added: number; removed: number }>();
  for (const f of files) {
    const parts = f.path.split('/');
    const folder = parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join('/') : '.';
    const g = groups.get(folder) ?? { files: 0, added: 0, removed: 0 };
    groups.set(folder, { files: g.files + 1, added: g.added + f.added, removed: g.removed + f.removed });
  }
  return [...groups.entries()]
    .map(([folder, g]) => ({ folder, ...g }) satisfies ChangedFolder)
    .sort((a, b) => b.files - a.files || a.folder.localeCompare(b.folder));
}

/** A piece of a sentence: plain words, or an address to press. */
type Piece = { readonly kind: 'text' | 'link'; readonly text: string };

const ADDRESS = /https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/g;

/**
 * A sentence cut into its plain words and the addresses in it, each address a piece of its own, whole.
 * @param sentence The sentence as its writer wrote it.
 */
export function linkedWords(sentence: string) {
  const pieces: Piece[] = [];
  let at = 0;
  for (const m of sentence.matchAll(ADDRESS)) {
    if (m.index > at) pieces.push({ kind: 'text', text: sentence.slice(at, m.index) });
    pieces.push({ kind: 'link', text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < sentence.length) pieces.push({ kind: 'text', text: sentence.slice(at) });
  return pieces;
}
