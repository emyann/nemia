/**
 * A person's marks on a run as a state machine: the marks a run carries (`RunMark`), read afresh from the files beside its record by
 * every pass and every verb (`runMarkOf`), never carried; the events that move them (`RunMarkEvent`), and what each does
 * (`runMarkMove`), proved law by law (contracts/run-marks.contract.ts). The store that writes those files asks `runMarkMove` before it
 * writes (`record/record.store.ts`, `record/files.store.ts`); what the marks mean to a pass is a table over them (`MARK_MEANS`), so a
 * mark added with no line there fails the typecheck. `runMarksDiagram` prints it for the package's README, between
 * `diagram:run-marks` markers. The machine's words are the contract's, which this file takes and hands on. Pure.
 *
 * A run's status is not here: it is worked out from its steps on every pass (`assess`) and never written.
 */
import type { RunMark, RunMarkEvent, RunMarkMove, RunMarkMoved, RunMarkRefusal } from '../../contracts/run-marks.contract.ts';

export type { RunMark, RunMarkEvent } from '../../contracts/run-marks.contract.ts';

/** A mark's three parts: whether the run is called off, pruned, held. */
type Parts = { readonly cancelled: boolean; readonly pruned: boolean; readonly held: boolean };

/** Each mark's parts, and so every mark: a mark added to the contract with no line here fails the typecheck. */
const PARTS: Readonly<Record<RunMark, Parts>> = {
  open: { cancelled: false, pruned: false, held: false },
  held: { cancelled: false, pruned: false, held: true },
  'called-off': { cancelled: true, pruned: false, held: false },
  'called-off-held': { cancelled: true, pruned: false, held: true },
  pruned: { cancelled: false, pruned: true, held: false },
  'pruned-held': { cancelled: false, pruned: true, held: true },
  'called-off-pruned': { cancelled: true, pruned: true, held: false },
  'called-off-pruned-held': { cancelled: true, pruned: true, held: true },
};

/** Every mark, in the order the diagram names them. */
export const RUN_MARKS = Object.keys(PARTS) as RunMark[];

/** Every event, each with the fact that makes it, as the diagram says it. */
export const RUN_MARK_EVENTS: Readonly<Record<RunMarkEvent, string>> = {
  hold: 'held',
  lift: 'its hold lifted',
  cancel: 'called off',
  prune: 'pruned',
  unprune: 'its prune taken back',
};

/**
 * The marks a run carries, by which of its three files are there: called off, pruned, held. Every set of them is some mark.
 * @param run Which of the three marks the run carries, each a boolean.
 */
export const runMarkOf = (run: Parts) => {
  if (run.cancelled) {
    if (run.pruned) return run.held ? 'called-off-pruned-held' : 'called-off-pruned';
    return run.held ? 'called-off-held' : 'called-off';
  }
  if (run.pruned) return run.held ? 'pruned-held' : 'pruned';
  return run.held ? 'held' : 'open';
};

/** The move to the marks `to`. */
const to = (parts: Parts) => ({ kind: 'edge', to: runMarkOf(parts) }) satisfies RunMarkMove;

/** The refusal `as`. */
const refused = (as: RunMarkRefusal) => ({ kind: 'refused', as }) satisfies RunMarkMove;

/** A hold put on a run whose marks are `at`: refused by the first mark that stands in its way, called off before pruned before held. */
const holdOn = (at: Parts) => {
  if (at.cancelled) return refused('cancelled') satisfies RunMarkMove;
  if (at.pruned) return refused('pruned') satisfies RunMarkMove;
  return (at.held ? refused('held') : to({ ...at, held: true })) satisfies RunMarkMove;
};

/**
 * What an event does to a run carrying some marks (contracts/run-marks.contract.ts).
 * @param from The marks the run carries, read from its files now.
 * @param event What is asked of the run: a hold, a lift, a call-off, a prune, or a prune taken back.
 */
export const runMarkMove: RunMarkMoved = (from: RunMark, event: RunMarkEvent) => {
  const at = PARTS[from];
  if (event === 'hold') return holdOn(at) satisfies RunMarkMove;
  if (event === 'lift') return (at.held ? to({ ...at, held: false }) : refused('not-held')) satisfies RunMarkMove;
  if (event === 'cancel') return (at.cancelled ? { kind: 'stays' } : to({ ...at, cancelled: true })) satisfies RunMarkMove;
  if (event === 'prune') return (at.pruned ? { kind: 'stays' } : to({ ...at, pruned: true })) satisfies RunMarkMove;
  return (at.pruned ? to({ ...at, pruned: false }) : refused('not-pruned')) satisfies RunMarkMove;
};

/**
 * What each mark means: whether nothing is kept for the run (`setAside`: called off or pruned); whether a pass acts on a person's ask of
 * it and asks anything of a person (`honoursAsks`: none of the three); and whether a verb takes a new ask of it (`takesAsks`: a pruned run
 * too, since the ask takes its prune back, unless its files went, which `takesAsks` in `record.ts` adds).
 */
export const MARK_MEANS: Readonly<
  Record<RunMark, { readonly setAside: boolean; readonly honoursAsks: boolean; readonly takesAsks: boolean }>
> = {
  open: { setAside: false, honoursAsks: true, takesAsks: true },
  held: { setAside: false, honoursAsks: false, takesAsks: false },
  'called-off': { setAside: true, honoursAsks: false, takesAsks: false },
  'called-off-held': { setAside: true, honoursAsks: false, takesAsks: false },
  pruned: { setAside: true, honoursAsks: false, takesAsks: true },
  'pruned-held': { setAside: true, honoursAsks: false, takesAsks: false },
  'called-off-pruned': { setAside: true, honoursAsks: false, takesAsks: false },
  'called-off-pruned-held': { setAside: true, honoursAsks: false, takesAsks: false },
};

/** Every move `runMarkMove` makes between two marks, read off it: each mark asked each event. */
const runMarkEdges = () =>
  RUN_MARKS.flatMap((from) =>
    (Object.keys(RUN_MARK_EVENTS) as RunMarkEvent[]).flatMap((event) => {
      const move = runMarkMove(from, event);
      return move.kind === 'edge' ? [{ from, to: move.to, event }] : [];
    }),
  );

/**
 * A person's marks on a run as a Mermaid state diagram: every move `runMarkMove` makes, by the fact that makes it.
 * Mermaid reads no hyphen in a state's id, so a mark with one is drawn under an id without it and named by its own word.
 * @public
 */
export const runMarksDiagram = () => {
  const id = (mark: RunMark) => mark.replaceAll('-', '_');
  return [
    'stateDiagram-v2',
    ...RUN_MARKS.filter((mark) => mark !== id(mark)).map((mark) => `  state "${mark}" as ${id(mark)}`),
    '  [*] --> open',
    ...runMarkEdges().map((e) => `  ${id(e.from)} --> ${id(e.to)}: ${RUN_MARK_EVENTS[e.event]}`),
  ].join('\n');
};
