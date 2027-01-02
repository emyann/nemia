/**
 * A step's tries, its sub-resources beside the run object: each try whole (`StepTry`), the tries of a step (`StepTries`), what a try signed
 * off with (`StepCloseout`) or why that does not read (`StepUnreadable`), and a closeout read narrowly
 * (`closeoutNarrowed`). Cut from `run.ts`, whose step they are of. Plain JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { Decided } from './decided.ts';
import { Actor } from './token.ts';
import { describedOne } from './meta.ts';
import { BODY_PAGE, SHORT_FIELD } from './reads.ts';
import { STEP_CODES } from './run.ts';
import { StepArtifact, StepAttempts, StepCheck } from './run-step.ts';
import {
  ANSWER_VIA,
  ARTIFACT_KINDS,
  FIELD_SHAPES,
  GATE_FILE_ANSWERS,
  GATE_FILE_CHANGES,
  OUTCOMES,
  STEP_PHASES,
  STEP_REASONS,
  TRY_CAUSES,
  WAIT_ON,
} from './words.ts';
import { VIEW_PARTS, VIEW_SOURCES } from './words-view.ts';
import { OutputDeclarer } from './workflow-output.ts';
import type { FieldUnheld } from '../contracts/field-unheld.contract.ts';

/** An array as the package's types hold one, mutable, so a page built off the object keeps their types. */
const List = <S extends Schema.Top>(item: S) => Schema.mutable(Schema.Array(item));
const Strings = List(Schema.String);
const NullString = Schema.NullOr(Schema.String);
const StepPhase = Schema.Literals(STEP_PHASES);
const StepReason = Schema.Literals(STEP_REASONS);

/** The questions one field of a closeout's output asks (`Question`, question.ts), in the order the agent gave them. */
export const AskedQuestions = List(
  Schema.Struct({
    title: Schema.String.annotate({ description: 'The question, in one line; unique among the questions of the field.' }),
    body: Schema.String.annotate({ description: 'What a person needs to know to answer it.' }),
    options: List(
      Schema.Struct({
        label: Schema.String.annotate({ description: 'The option, as a person picks it; unique among the options.' }),
        meaning: Schema.String.annotate({ description: 'What picking it means.' }),
      }),
    ).annotate({ description: 'The options it offers.' }),
    recommended: Schema.NullOr(Schema.Union([Schema.String, List(Schema.String)])).annotate({
      description:
        'The option the agent recommends, as it wrote it: one label, or a list of labels on a question that takes multiple; null where none.',
    }),
    multiple: Schema.Boolean.annotate({ description: 'Whether several options may be chosen together.' }),
  }),
).annotate({ description: 'Its questions, in the order the agent gave them.' });

/** A closeout's questions under one field of its output (`Asked`, question.ts). */
const Asked = Schema.Struct({
  field: Schema.String.annotate({ description: 'The output field the questions were asked under.' }),
  questions: AskedQuestions,
});

/** A JSON object whose keys a step's workflow decides (a closeout's `output`, the schema it was read by). */
const Fields = Schema.Record(Schema.String, Schema.Unknown);

/** A view's root and its nodes, as a closeout's and its gate's are both served. */
const VIEW_NODES = {
  root: Schema.String.annotate({ description: 'The key of the node the view starts from.' }),
  elements: Schema.Record(
    Schema.String,
    Schema.Struct({
      type: Schema.Literals(VIEW_PARTS).annotate({ description: 'The part that draws the node.' }),
      props: Fields.annotate({
        description:
          'What the part takes, each prop a plain value or `{ "$state": "/output/<field>" }`: a JSON Pointer to its value in the `output` of the same closeout, which the view never repeats.',
      }),
      children: Strings.annotate({ description: 'The keys of the nodes it holds, in order.' }),
    }),
  ).annotate({ description: 'The nodes, by key; a field of the output is the node `field:<name>`.' }),
};

/**
 * A closeout's view, resolved (`CloseoutView`, the orchestrator's view.ts): what a surface draws of the closeout, as a flat map of
 * nodes under a root, each a part of the catalog (`VIEW_PARTS`) with its props and the keys of the nodes it holds. A field of
 * the output is the node `field:<name>`, which names the field and repeats none of its value: a prop the field fills is bound to it,
 * `{ "$state": "/output/<field>" }`, and read from the closeout's `output` by whoever draws it. The props once held the values
 * themselves, a break of `nemia/v1` made at once.
 */
export const CloseoutView = Schema.Struct({
  source: Schema.Literals(VIEW_SOURCES).annotate({ description: "Who wrote the view: Nemia's default, or the step's author." }),
  ...VIEW_NODES,
});

/**
 * A gate's view, resolved (`GateView`, the orchestrator's view.ts): what a surface draws of the closeout where a person decides at its
 * gate, as its step's author wrote it (`gateView:`) or as Nemia makes it, with whatever approving acts on that it left out at its end, in
 * the same nodes as `CloseoutView`, read from the same `output`.
 */
export const GateView = Schema.Struct({
  source: Schema.Literals(VIEW_SOURCES).annotate({
    description:
      "Who wrote the view: Nemia's default, or the step's author, after whose nodes Nemia adds what approving acts on and they left out.",
  }),
  ...VIEW_NODES,
});

/**
 * What a try signed off with, as the page reads it (`StepCloseout`, tries.verb.ts): its outcome, summary, body and needs, the files and
 * values it handed on, the fields its workflow asked for (`output`) and the schema they were read by, the replies to findings, its
 * questions, what it left out or was refused, and the closeout as it came (`raw`).
 */
export const StepCloseout = Schema.Struct({
  apiVersion: NullString.annotate({ description: 'The version the closeout says it is written in; null where it says none.' }),
  outcome: Schema.Literals(OUTCOMES).annotate({ description: 'How the try signed off: done, or blocked.' }),
  summary: Schema.String.annotate({ description: 'Its one line on what it did.' }),
  body: NullString.annotate({ description: 'Its markdown account, one page of it on a narrowed read; null where it wrote none.' }),
  needs: NullString.annotate({ description: 'What a person has to settle, on a blocked closeout; null otherwise.' }),
  artifacts: List(StepArtifact).annotate({ description: 'The files it handed on, each kept, removed, lost, or only its path.' }),
  values: List(
    Schema.Struct({
      name: Schema.String.annotate({ description: "The value's name." }),
      value: Schema.String.annotate({ description: 'The value.' }),
      link: NullString.annotate({ description: 'A link to it where the value is an address; null otherwise.' }),
    }),
  ).annotate({
    description: 'The values it handed on, each with its name, and a link where the value is an address.',
  }),
  refused: Strings.annotate({ description: 'The files it named that were refused, not handed on.' }),
  output: Fields.annotate({ description: 'The fields its workflow asked for, by name; a narrowed read leaves the long ones out.' }),
  missing: Strings.annotate({ description: 'The fields its workflow asked for that it left out.' }),
  replies: Schema.NullOr(
    List(
      Schema.Struct({
        finding: Schema.String.annotate({ description: 'The finding it answers.' }),
        answer: Schema.String.annotate({ description: "Its answer: fixed or won't fix." }),
        why: Schema.String.annotate({ description: 'Why it answered so.' }),
      }),
    ),
  ).annotate({
    description: "Its answer to each finding it was handed: the finding, fixed or won't fix, and why; null where it gave none.",
  }),
  schema: Fields.annotate({ description: 'The JSON Schema its output was read by.' }),
  /** The shape (`FIELD_SHAPES`) of each field of `schema` its step's output marked by `x-shape`; absent where it marked none. */
  shapes: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Literals(FIELD_SHAPES)).annotate({
      description: 'The shape of each field of its schema its output marked by x-shape; absent where it marked none.',
    }),
  ),
  /** Who declares each field of `schema` (`OutputDeclarer`), on a read that names fields; absent from any other, and where not known. */
  owners: Schema.optionalKey(
    Schema.Record(Schema.String, OutputDeclarer).annotate({
      description:
        "Who asked for each field of its schema, the step's agent or the step, with the schema file, off the run's frozen step, on a read that names fields (?fields=); absent otherwise, and on a run that did not keep it.",
    }),
  ),
  tallies: List(
    Schema.Struct({
      tally: Schema.String.annotate({
        description:
          'The count its step declares (`tally:`), as the step wrote it; for a `field.key=*` entry, `field.key=<value>` of each value the closeout holds.',
      }),
      value: Schema.NullOr(Schema.Finite).annotate({ description: 'What the count is on this closeout; null where its field is absent.' }),
    }),
  ).annotate({
    description:
      'Each count its step declares, valued off this closeout, in the step order; empty where it declares none, and where a `field.key=*` entry finds no value.',
  }),
  questions: List(Asked).annotate({ description: 'Its questions, by the output field they were asked under, each with its options.' }),
  raw: describedOne(Schema.Unknown, 'The closeout as it came, on a read that names every field (?fields=*); null otherwise.'),
  /** What a surface draws of the closeout (`CloseoutView`), on a read that names every field; absent from any other. */
  view: Schema.optionalKey(
    CloseoutView.annotate({
      description:
        'What a surface draws of the closeout: each given field as a part of the catalog with its props, on a read that names every field (?fields=*); absent otherwise.',
    }),
  ),
  /** What a surface draws of the closeout at its gate (`GateView`), on a read that names every field; absent from any other. */
  gateView: Schema.optionalKey(
    GateView.annotate({
      description:
        "What a surface draws of the closeout at the step's gate: the view the step's author wrote or Nemia's default, with everything approving acts on, on a read that names every field (?fields=*); absent otherwise, on a step with no gate, and on an earlier try.",
    }),
  ),
  /**
   * The names of the fields of `output` a narrowed read left out (`closeoutNarrowed`, asked with `?fields=`), each to be asked for by
   * name; absent from a whole read.
   */
  outputLeftOut: Schema.optionalKey(
    Strings.annotate({
      description: 'The fields of output a narrowed read left out, each to be asked for by name (?fields=); absent from a whole read.',
    }),
  ),
  /** How many files a read that did not ask for them left out of `artifacts` (`closeoutNarrowed`); absent where they were asked. */
  artifactsLeftOut: Schema.optionalKey(
    Schema.Finite.annotate({
      description:
        'How many files it handed on, where a read left them out of artifacts: ask for them with ?include=artifacts. Absent where they were asked.',
    }),
  ),
  /** The character of `body` to read on from (`?bodyFrom=`), where a read answered one page of it and more is left; absent otherwise. */
  bodyNext: Schema.optionalKey(
    Schema.Finite.annotate({
      description:
        'The character of body to read on from (?bodyFrom=), where a read answered one page of it and more is left; absent otherwise.',
    }),
  ),
}).annotate({ identifier: 'StepCloseout' });
export type StepCloseout = typeof StepCloseout.Type;

/**
 * The names a narrowing query lists — `?fields=` of a closeout's `output`, `?diffs=` of a decision's paths — as JSON:API spells a sparse
 * fieldset: comma-separated, each name trimmed, an empty one naming none, `*` naming every one. Pure.
 *
 * @param fields The query's text, as it was sent.
 */
export const fieldsNamed = (fields: string) =>
  fields
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');

/**
 * The first name `fields` asks that no closeout of the answer knows, or null where each is known, is `*`, or no closeout is there to judge
 * by. Pure.
 *
 * @param asked The names `?fields=` lists (`fieldsNamed`).
 * @param known The fields each closeout of the answer knows: those it gave, and those it says it did not (`missing`).
 */
export const fieldUnheld: FieldUnheld = (asked, known) =>
  known.length === 0 ? null : (asked.find((name) => name !== '*' && !known.some((names) => names.includes(name))) ?? null);

/**
 * A closeout as it came (`raw`), narrowed as the closeout's own keys are, so what a read leaves out of one it leaves out of both: its
 * `body` cut to the characters `[from, to)`, where it is a string, and its `artifacts` left out where they are not asked. A `raw` that is
 * no object as it is.
 */
const rawNarrowed = (raw: unknown, from: number, to: number, artifacts: boolean) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const { artifacts: files, ...rest } = raw as { readonly artifacts?: unknown; readonly body?: unknown };
  return {
    ...rest,
    ...(artifacts && files !== undefined ? { artifacts: files } : {}),
    ...(typeof rest.body === 'string' ? { body: rest.body.slice(from, to) } : {}),
  };
};

/** The page of a closeout's `body` a read asks for: the character it starts at, and how many it holds at most. */
export type BodyPage = { readonly from: number; readonly limit: number };

/**
 * `closeout` read narrowly, as every read of it is: what a person decides on — its outcome, summary, needs and values, its
 * questions, replies, what it left out and was refused — whole; its `body` cut to the page `body` asks (`BODY_PAGE` by default, never
 * past its most), `bodyNext` the character to read on from where more is left; of its `output` (and the `schema` it was read by) the
 * fields `fields` names — every one where it names `*`, and where it is not given those whose JSON is at most `SHORT_FIELD` characters —
 * those it left out named in `outputLeftOut`; the closeout as it came (`raw`) kept where `fields` names `*`, narrowed the
 * same way (`rawNarrowed`), else left out, as null; who declares each field kept (`owners`) where `fields` is given; and the files it
 * handed on (`artifacts`) where they are asked, else none, counted in `artifactsLeftOut`. Pure.
 *
 * @param closeout The closeout read whole.
 * @param fields The names `?fields=` lists (`fieldsNamed`), or undefined where it was not given.
 * @param body The page of its `body` asked for: the character it starts at, and how many it holds at most.
 * @param artifacts Whether the files it handed on are asked.
 */
export const closeoutNarrowed = (
  closeout: StepCloseout,
  fields: readonly string[] | undefined,
  body: BodyPage = { from: 0, limit: BODY_PAGE.byDefault },
  artifacts = false,
) => {
  const keeps = (name: string) =>
    fields === undefined
      ? (JSON.stringify(closeout.output[name]) ?? '').length <= SHORT_FIELD
      : fields.includes('*') || fields.includes(name);
  const kept = <V>(record: Readonly<Record<string, V>>) => Object.fromEntries(Object.entries(record).filter(([name]) => keeps(name)));
  const from = Math.max(0, body.from);
  const to = from + Math.min(Math.max(1, body.limit), BODY_PAGE.most);
  const whole = closeout.body;
  const { bodyNext: _bodyNext, view, gateView, owners, ...rest } = closeout;
  return {
    ...rest,
    ...(artifacts ? {} : { artifacts: [], artifactsLeftOut: closeout.artifacts.length }),
    body: whole === null ? null : whole.slice(from, to),
    ...(whole !== null && to < whole.length ? { bodyNext: to } : {}),
    output: kept(closeout.output),
    schema: kept(closeout.schema),
    ...(closeout.shapes === undefined ? {} : { shapes: kept(closeout.shapes) }),
    ...(fields === undefined || owners === undefined ? {} : { owners: kept(owners) }),
    raw: fields?.includes('*') === true ? rawNarrowed(closeout.raw, from, to, artifacts) : null,
    ...(fields?.includes('*') === true && view !== undefined ? { view } : {}),
    ...(fields?.includes('*') === true && gateView !== undefined ? { gateView } : {}),
    outputLeftOut: Object.keys(closeout.output).filter((name) => !keeps(name)),
  };
};

/** Why a try's closeout does not read, and what it held (`StepUnreadable`, tries.verb.ts). */
export const StepUnreadable = Schema.Struct({
  error: Schema.String.annotate({ description: "Why the try's closeout does not read." }),
  raw: describedOne(Schema.Unknown, 'What it held, as it came.'),
}).annotate({ identifier: 'StepUnreadable' });
export type StepUnreadable = typeof StepUnreadable.Type;

/** One answer of a gate that lists files (`filesAnsweredServed`, gate-files.ts): who, when, and each file with what was said of it. */
export const FilesAnswered = Schema.Struct({
  at: Schema.String.annotate({ description: 'When the answer was given.' }),
  actor: Schema.optionalKey(Actor),
  decided: Schema.optionalKey(Decided),
  base: Schema.String.annotate({ description: 'The commit of the base branch the files were compared with.' }),
  head: Schema.String.annotate({ description: "The commit of the run's branch the answer is about." }),
  message: Schema.optionalKey(Schema.String.annotate({ description: 'The words given for the whole answer; absent where none were.' })),
  items: Schema.Array(
    Schema.Struct({
      path: Schema.String.annotate({ description: "The file's path from the root of the repository." }),
      change: Schema.Literals(GATE_FILE_CHANGES).annotate({ description: 'How the branch changed the file.' }),
      content: NullString.annotate({ description: "What names the file's content as it was answered; null for a removed file." }),
      kind: Schema.Literals(ARTIFACT_KINDS).annotate({
        description: 'How a client shows the file, by its extension: image, text or other.',
      }),
      before: NullString.annotate({
        description: 'The address the file is read at as it was on the base (steps.gateFile); null for an added file.',
      }),
      after: NullString.annotate({
        description: 'The address the file is read at as it was answered (steps.gateFile); null for a removed file.',
      }),
      answer: Schema.Literals(GATE_FILE_ANSWERS).annotate({ description: 'What the person said of the file: `accept` or `decline`.' }),
      message: Schema.optionalKey(
        Schema.String.annotate({ description: 'What was wrong with the file, in the words given for it alone; absent where none were.' }),
      ),
      says: Schema.optionalKey(
        Schema.String.annotate({
          description: 'What a step had said of the file as it was answered, in a sentence; absent where none had.',
        }),
      ),
    }),
  ).annotate({ description: 'The files the gate asked about, each with its answer, and those it only showed that were declined.' }),
  refused: Schema.optionalKey(
    Schema.String.annotate({
      description: 'Why a no was not taken: the run went on past the gate before the work was sent back; absent on any other answer.',
    }),
  ),
}).annotate({ identifier: 'FilesAnswered' });
export type FilesAnswered = typeof FilesAnswered.Type;

/**
 * One try of a step whole (`StepTry`, tries.verb.ts): its number, round and why it was moved behind (null for the current), its task, where
 * it stands as codes and in words, its attempts, check, closeout or why that does not read, and a person's answer to it.
 */
export const StepTry = Schema.Struct({
  try: Schema.Finite.annotate({ description: "The try's number, from 1." }),
  round: Schema.Finite.annotate({ description: "The round of the step's loop it was filed in, from 1." }),
  cause: Schema.NullOr(Schema.Literals(TRY_CAUSES)).annotate({
    description: 'Why it was moved behind, as a code; null for the current try.',
  }),
  sentBack: Schema.optionalKey(
    Schema.Struct({
      by: Schema.optionalKey(Actor),
      message: Schema.optionalKey(Schema.String.annotate({ description: 'What the work was sent back for, in the words given.' })),
    }).annotate({
      description:
        "On a try whose work was sent back, by a merge of the loop or by a person at the step's gate: who sent it back and what for, each where it was said. Absent on any other try.",
    }),
  ),
  current: Schema.Boolean.annotate({ description: "Whether it is the step's current try." }),
  taskId: NullString.annotate({
    description: 'Its task; null while none was filed, and always for a try of a wait node, which runs no session.',
  }),
  note: NullString.annotate({ description: 'What nemia get runs prints beside it; null where nothing.' }),
  phase: StepPhase.annotate({ description: 'Where it is in its life, as a code: the phase its reason stands in.' }),
  reason: StepReason.annotate({ description: 'Why it is in its phase, as a code.' }),
  on: Schema.NullOr(Schema.Literals(WAIT_ON)).annotate({
    description: 'What it waits on, set exactly when its reason is Waiting; null otherwise.',
  }),
  via: Schema.NullOr(Schema.Literals(ANSWER_VIA)).annotate({
    description: 'Where an awaited answer is asked, set only when its reason is AwaitingAnswer; null otherwise.',
  }),
  message: Schema.String.annotate({ description: 'Where it stands, in the sentence a person reads.' }),
  attempts: StepAttempts,
  check: Schema.NullOr(StepCheck).annotate({
    description: 'The check it is judged by: the first of its checks that refused, else the first not passed; null where it has none.',
  }),
  checks: Schema.optionalKey(
    Schema.Array(StepCheck).annotate({
      description:
        "Every check of the try, in the step's order, where its step has several; absent for a step with one, whose check is `check`, or none.",
    }),
  ),
  closeout: Schema.NullOr(StepCloseout).annotate({
    description: 'What it signed off with; null while it has not, or where its closeout does not read.',
  }),
  asked: Schema.NullOr(
    Schema.Struct({
      questions: Schema.Finite.annotate({ description: 'How many questions it asked, whatever its step named the field they are in.' }),
      toDo: Schema.Finite.annotate({ description: 'How many things it asked that only a person can do outside Nemia.' }),
    }),
  ).annotate({
    description:
      "What it asked of a person, as counts, zero where it asked none; null where that is not known: it has not signed off, or its closeout, its questions or its asks do not read. Answered beside whatever keys are asked; the run's decision lists what waits for an answer now.",
  }),
  unreadable: Schema.NullOr(StepUnreadable).annotate({
    description: 'Why its closeout does not read, and what it held; null where it reads or there is none.',
  }),
  answer: NullString.annotate({
    description:
      'What a person said to this try when they asked for it (nemia retry --message); null for a try nobody answered, and for every first try.',
  }),
  answeredBy: Schema.optionalKey(Actor),
  decided: Schema.optionalKey(Decided),
  filesAnswered: Schema.optionalKey(
    Schema.Array(FilesAnswered).annotate({
      description:
        'The answers the try was given at a gate that lists files, oldest first: more than one where the branch moved after a yes. Absent where it was given none, and for files declined before answers were kept.',
    }),
  ),
})
  .check(STEP_CODES)
  .annotate({ identifier: 'StepTry' });
export type StepTry = typeof StepTry.Type;

/** A step's tries, earliest first, the current one last, the `tries` part of the step read (`GET /api/runs/:runId/steps/:step`). */
export const StepTries = Schema.Struct({
  tries: List(StepTry).annotate({ description: "The step's tries, earliest first, the current one last." }),
}).annotate({ identifier: 'StepTries' });
export type StepTries = typeof StepTries.Type;
