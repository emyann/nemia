/**
 * A page of the runs as a table (`runTable`), Kubernetes' server-side printing of a list (`objects`' `Table`): the columns `nemia get runs`
 * prints of a run — its name, where it stands (its word, held, and each step that waits on a person in that step's word: `BLOCKED`,
 * `rounds exhausted`, `over budget`…), its brief's first line cut at 56, what it cost, whether it was cancelled or pruned, and what waits
 * on you with the command that answers it (`→ to decide`, `→ waiting on you`, a hold) — and, shown when asked wide, its labels and each
 * step with its word and branch; a row per run of the page, its cells in the columns' order, and the run's metadata beside them, as
 * Kubernetes gives a row's object (`PartialObjectMetadata`). Every cell is read off the `Run` the list judged, in the words its status
 * already carries. A run of the page that could not be judged is a row too, its note saying why, as `nemia get runs` says it unreadable.
 * The api answers it to a list asked for a `Table` (`TABLE_ACCEPT`), so no client keeps a printer of the runs. Pure.
 */
import {
  actorWords,
  headline,
  type Run,
  type RunList,
  type RunStepStatus,
  type RunUnjudged,
  type Table,
  type TableColumnDefinition,
  waitingBesides,
} from 'objects';
import { ranOnWords } from '../release/index.ts';

/** How much of a brief's first line a row shows, as `nemia get runs` cuts it. */
const BRIEF_WIDTH = 56;

/** The columns of a run's row, in the order its cells are. */
export const RUN_COLUMNS: readonly TableColumnDefinition[] = [
  { name: 'Name', type: 'string', format: 'name', description: "The run's name, its id.", priority: 0 },
  {
    name: 'Status',
    type: 'string',
    format: '',
    description:
      "The run's word, `held` where a person holds it, and each step that waits on you in its own word (BLOCKED, rounds exhausted…).",
    priority: 0,
  },
  { name: 'Brief', type: 'string', format: '', description: "The first line of the run's brief, cut at 56 characters.", priority: 0 },
  { name: 'Cost', type: 'string', format: '', description: 'What the run has cost, where measured.', priority: 0 },
  {
    name: 'Note',
    type: 'string',
    format: '',
    description: 'Whether the run was cancelled or pruned, or why it could not be read.',
    priority: 0,
  },
  {
    name: 'Waits',
    type: 'string',
    format: '',
    description:
      'What waits on you and the command that answers it: what to decide, the steps waiting on you, a hold, and the result branches; empty for nothing.',
    priority: 0,
  },
  { name: 'Labels', type: 'string', format: '', description: "The run's labels, key=value, comma-separated.", priority: 1 },
  {
    name: 'Steps',
    type: 'string',
    format: '',
    description: 'Each step in its word, with its cost, its branch where it has one and its note, semicolon-separated.',
    priority: 1,
  },
];

/** A run's labels, `key=value` by key, comma-separated: empty for none. */
const labelsCell = (labels: Readonly<Record<string, string>>) =>
  Object.keys(labels)
    .sort()
    .map((key) => `${key}=${labels[key] ?? ''}`)
    .join(',');

/** Whether a run was cancelled or pruned, as `nemia get runs` marks its head line; empty for neither. */
const calledOff = (run: Run) => [...(run.status.cancelledAt ? ['cancelled'] : []), ...(run.status.pruned ? ['pruned'] : [])].join(', ');

/** The engine's bare word for a session that waits on its harness, which a step's `waitingFor` words. */
const NEEDS_HUMAN = 'needs-human';

/** A step's word as `nemia get runs` shows it: a session that awaits an answer says what it waits for. */
const stepWordOf = (step: RunStepStatus) =>
  step.reason === 'AwaitingAnswer' && step.via === 'session' && step.waitingFor ? `${NEEDS_HUMAN}: ${step.waitingFor.words}` : step.message;

/** Who has a run in hand, as `nemia get runs` names them: the name given, else the caller who put it (`actorWords`), else someone. */
const assigneeName = ({ name, actor }: NonNullable<Run['status']['assignee']>) => name ?? (actor ? actorWords(actor) : 'someone');

/**
 * Where the run stands: its word, `held` under a person's hold, `assigned to <name>` while someone has it in hand, then each step waiting
 * on you in its word.
 */
const statusCell = ({ status }: Run) => {
  const word = [
    status.status,
    ...(status.holding ? ['held'] : []),
    ...(status.assignee ? [`assigned to ${assigneeName(status.assignee)}`] : []),
  ].join(', ');
  const asking = status.waitingOnYou.map((name) => {
    const step = status.steps.find((s) => s.name === name);
    return step ? `${name} ${stepWordOf(step)}` : name;
  });
  return asking.length ? `${word} — ${asking.join('; ')}` : word;
};

/** Why a run waits on another that never succeeds, and where its fixes are. */
const blockedWords = (name: string, { message, blockers }: Pick<NonNullable<Run['status']['waiting']>, 'message' | 'blockers'>) =>
  `${blockers.length ? blockers.map((b) => b.message).join(' ') : (message ?? '')} — nemia decide ${name}`;

/**
 * A hold in `nemia get runs`'s words, with what lifts it: why and `nemia decide` where a run it names never succeeds, nothing while the
 * tick lifts it.
 */
const holdWords = (name: string, holding: NonNullable<Run['status']['holding']>) => {
  const lifting = holding.runs.length > 0 && holding.runs.every((r) => r.released);
  if (holding.waitingOnYou) return `${holding.word}: ${blockedWords(name, holding)}`;
  return lifting ? holding.word : `${holding.word} — nemia hold ${name} --off lifts it`;
};

/**
 * Whether no result branch is left to name: none at all, or what to decide names every one already — it names only those ahead of the
 * base, so a result branch that is not is still named.
 */
const resultNamed = ({ result = [], toDecide }: Run['status']) =>
  result.every((branch) => toDecide?.kind === 'result' && toDecide.branches.includes(branch));

/**
 * What waits on you, as `nemia get runs` said it under a run (`asksLines`): what to decide with its command, the steps waiting on you (an
 * approval named once) with `nemia decide`, a run waited on that never lands with why and `nemia decide`, a hold with what lifts it — each
 * asked of its assignee instead while someone has the run in hand, with who, when it comes back and how to give it back — and where its
 * work ended up (`result`), merged or not, unless what to decide names those branches already.
 */
const waitsCell = ({ metadata: { name }, status }: Run) => {
  const { toDecide, waiting, holding, assignee } = status;
  const asked = waitingBesides(status);
  const of = assignee ? `asked of ${assigneeName(assignee)}` : 'waiting on you';
  return [
    ...(toDecide ? [`to decide: ${toDecide.said}`] : []),
    ...(asked.length ? [`${of}: ${asked.join(', ')} — nemia decide ${name}`] : []),
    ...(waiting?.waitingOnYou ? [`${of}: ${blockedWords(name, waiting)}`] : []),
    ...(holding ? [holdWords(name, holding)] : []),
    ...(assignee ? [`${assignee.word} — nemia assign ${name} --off gives it back`] : []),
    ...(resultNamed(status) ? [] : [`result: ${(status.result ?? []).join(', ')} — nemia decide ${name}`]),
  ].join('; ');
};

/**
 * What the session of a step at work runs on (`ranOnWords`): `on v1.2.0, <harness> <version>`, off its current try's latest attempt while
 * that has not ended; nothing for one that ended, or recorded neither.
 */
const ranOnOf = ({ attempts: { latest } }: RunStepStatus) =>
  latest && latest.ended === null ? (ranOnWords(latest.release, latest.harness) ?? undefined) : undefined;

/** How many questions a step's closeout asks of you, as `nemia get runs` notes it; nothing where it asks none. */
const asksWords = ({ asks }: RunStepStatus) => (asks ? `asks ${asks} question${asks === 1 ? '' : 's'}` : undefined);

/** The condition a step waits on, in one sentence, as its `now` says it; nothing for a step at anything else. */
const awaitedWords = ({ reason, now }: RunStepStatus) => (reason === 'Checking' || reason === 'AwaitingCondition' ? now : undefined);

/**
 * Each step in its word, its cost, its branch and its note — its own, the condition it waits on, the questions it asks, what it runs on and
 * what it was denied — as `nemia get runs` printed a line per step.
 */
const stepsCell = ({ status }: Run) =>
  status.steps
    .map((step) => {
      const note = [step.note, awaitedWords(step), asksWords(step), ranOnOf(step), step.denied?.words].filter(Boolean).join(' · ');
      const said = [step.name, stepWordOf(step), step.spent?.said, step.branch].filter(Boolean).join(' ');
      return note ? `${said} · ${note}` : said;
    })
    .join('; ');

/** A row's object, as Kubernetes gives one beside a table's row: the item's metadata alone. */
const partialOf = (metadata: Run['metadata']) => ({ kind: 'PartialObjectMetadata', apiVersion: 'meta.k8s.io/v1', metadata });

/**
 * The cells of `run`'s row, in `RUN_COLUMNS`' order.
 * @param run The run of the row, as its list serves it.
 */
export const runCells = (run: Run) => [
  run.metadata.name,
  statusCell(run),
  headline(run.spec.brief).slice(0, BRIEF_WIDTH),
  run.status.cost?.said ?? '',
  calledOff(run),
  waitsCell(run),
  labelsCell(run.metadata.labels),
  stepsCell(run),
];

/** The steps of a run that could not be judged, each in its word off the run's record and its branch, as `nemia get runs` printed them. */
const unjudgedStepsCell = ({ steps = [] }: RunUnjudged) =>
  steps.map((step) => [step.name, step.message, step.branch].filter(Boolean).join(' ')).join('; ');

/** The cells of a run that could not be judged: its name, why as its note, and its steps as its record says them. */
const unjudgedCells = (run: RunUnjudged) => [run.name, '', '', '', `unreadable: ${run.error}`, '', '', unjudgedStepsCell(run)];

/**
 * `list` as a table: its page's place (`continue`), `RUN_COLUMNS`, and a row per run of the page, the judged first.
 * @param list The page of runs, judged and unjudged, with its place.
 */
export const runTable = (list: RunList) =>
  ({
    kind: 'Table',
    apiVersion: 'meta.k8s.io/v1',
    metadata: list.metadata.continue === undefined ? {} : { continue: list.metadata.continue },
    columnDefinitions: RUN_COLUMNS,
    rows: [
      ...list.items.map((run) => ({ cells: runCells(run), object: partialOf(run.metadata) })),
      ...(list.unjudged ?? []).map((run) => ({ cells: unjudgedCells(run) })),
    ],
  }) satisfies Table as Table;
