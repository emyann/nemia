/**
 * A view previewed before any run: an output schema, a view or none, what it is drawn for and a sample output or none, judged by the code
 * that judges a step's files (`outputJudged`, `viewJudged`, `viewFaults`) and filled by the code that fills a real closeout (`viewsOf`).
 * In two halves, since the sample is checked against the schema off this thread between them (`sampleChecked`): `previewRead` holds the
 * sizes first, before anything else is read, then judges the schema and the view and takes the sample; `previewAnswered` takes what the
 * check found and answers. A fact only a run has is absent, never invented. Pure.
 */
import { filesHandedOf, type FieldShape, type StepAsk, type ViewPreview, type ViewPreviewAsked } from 'objects';
import { isObject } from 'effect/Predicate';
import { budgetFields, budgetsOf, proposalRefusal, proposedBudgets } from '../budget/budget.ts';
import { changeFields, changesOf, changesRefusals } from '../changes/index.ts';
import { declaredOutput, type Closeout } from '../closeout/index.ts';
import { budgetsUnspent } from '../gate-budgets/gate-budgets.ts';
import { changeOf } from '../gate-changes/gate-changes.ts';
import { outputJudged, viewJudged } from '../keys/index.ts';
import { partFields, partsRefusals } from '../parts/parts.ts';
import { askedQuestions, questionFields, questionRefusals } from '../question/index.ts';
import { askFields, asksRefusals, stepAsksOf, waitWords } from '../step-asks/step-asks.ts';
import { LOOP_REPLIES, outputFields, type StepOutput, type StepSpec } from '../step/step.ts';
import { viewFaults } from '../view/index.ts';
import { viewsOf } from '../view-fill/view-fill.ts';
import type { FieldGiven, SampleFault, SampleStopped } from './sample-fault.ts';
import { sampleOf } from './sample.ts';

/** One thing refused, as it is served. */
type Refusal = ViewPreview['refusals'][number];

/**
 * The most characters each part may hold as JSON: what is read of them on the daemon's thread takes time by their size, and the largest
 * a real step has is a third of it.
 */
export const PREVIEW_SIZES = { schema: 32 * 1024, view: 32 * 1024, output: 64 * 1024 } as const;

/** The most levels of lists and objects each part may nest: its readers on the daemon's thread take a part of its stack for each one. */
export const PREVIEW_LEVELS = 200;

/** What a refusal a save does not make ends on, so nobody thinks the save would fail too. */
const PREVIEW_ALONE = "This is the preview's own limit: a save does not check it.";

/** The most characters of ajv's own words a refusal repeats: they can hold a pattern whole. */
const SAID_MOST = 300;

/** The answer that refuses. */
const refusing = (refusals: readonly Refusal[]) => ({ refusals, drawn: null }) satisfies ViewPreview;

/** What stopped the check of the sample: its reason as it is served, and its words. */
const STOPPED = {
  time: { reason: 'Timeout', said: 'takes more than 3 seconds to check the output by' },
  memory: { reason: 'OutOfMemory', said: 'takes more than 128 MB to check the output by' },
  depth: { reason: 'TooDeep', said: 'nests too deep to check the output by' },
} as const satisfies Readonly<Record<SampleStopped, { reason: Refusal['reason']; said: string }>>;

/** The refusal of a schema whose check was stopped. */
const stoppedRefusal = (by: SampleStopped) =>
  ({
    of: 'schema',
    node: null,
    reason: STOPPED[by].reason,
    message: `The schema ${STOPPED[by].said}: give it less nesting, fewer branches (\`anyOf\`, \`oneOf\`) or a simpler \`pattern\`, or send a smaller output. ${PREVIEW_ALONE}`,
  }) satisfies Refusal;

/** Whether `value` nests more than `PREVIEW_LEVELS` lists and objects, read a level at a time, so no depth of it holds the stack. */
const tooDeep = (value: unknown) => {
  let level: readonly unknown[] = [value];
  for (let levels = 0; levels <= PREVIEW_LEVELS; levels += 1) {
    level = level.filter((held) => typeof held === 'object' && held !== null);
    if (level.length === 0) return false;
    level = level.flatMap((held) => Object.values(held as object) as unknown[]);
  }
  return true;
};

/** The refusal of each part that nests deeper, or is longer, than it may be: a part too deep is not written out to be measured. */
const sizeRefusals = (asked: ViewPreviewAsked) =>
  (['schema', 'view', 'output'] as const).flatMap<Refusal>((of) => {
    const part = asked[of];
    if (part === undefined) return [];
    if (tooDeep(part))
      return [
        {
          of,
          node: null,
          reason: 'TooDeep',
          message: `The ${of} nests more than ${PREVIEW_LEVELS} levels of lists and objects, the most a preview reads: nest it less. ${PREVIEW_ALONE}`,
        },
      ];
    const length = JSON.stringify(part).length;
    const most = PREVIEW_SIZES[of];
    if (length <= most) return [];
    return [
      {
        of,
        node: null,
        reason: 'TooLong',
        message: `The ${of} is ${length} characters as JSON, and a preview reads at most ${most}: send a smaller one. ${PREVIEW_ALONE}`,
      },
    ];
  });

/** The place of `field` in an output, as a JSON Pointer. */
const pointerOf = (field: string) => `/${field.replaceAll('~', '~0').replaceAll('/', '~1')}`;

/** A step that has nothing but `output`, which the readers of a closeout's shaped fields are handed. */
const stepOf = (output: StepOutput) => ({ name: 'this step', kind: 'step', after: [], output }) as unknown as StepSpec;

/** A closeout that gave `output` and nothing else. */
const closeoutOf = (output: Record<string, unknown>) => ({ outcome: 'done', summary: '', artifacts: [], output }) satisfies Closeout;

/** The shape of each field of `output` that has one: marked, or written out as the shape's own schema, which a run reads the same. */
const shapesOf = (output: StepOutput) => {
  const step = stepOf(output);
  const written = {
    questions: questionFields(step),
    budgets: budgetFields(step),
    parts: partFields(step),
    changes: changeFields(step),
    asks: askFields(step),
  } satisfies Partial<Record<FieldShape, readonly string[]>>;
  const named = (Object.keys(written) as (keyof typeof written)[]).flatMap((shape) =>
    written[shape].map((field) => [field, shape] as const),
  );
  return { ...output.shapes, ...Object.fromEntries(named) } satisfies Record<string, FieldShape> as Record<string, FieldShape>;
};

/** The view asked for, judged: what is wrong with it, and the output with the view as its step's would hold it. */
const viewRead = (asked: ViewPreviewAsked, output: StepOutput) => {
  if (asked.view === undefined) return { refusals: [], output };
  const spec = viewJudged(asked.view);
  if ('message' in spec)
    return { refusals: [{ of: 'view', node: null, reason: 'Invalid', message: `The view ${spec.message}` } satisfies Refusal], output };
  const refusals = viewFaults(spec, output, asked.use, 'step').map(
    ({ node, message }) => ({ of: 'view', node, reason: 'Invalid', message }) satisfies Refusal,
  );
  const view = { file: 'the view', spec };
  return { refusals, output: { ...output, ...(asked.use === 'gate' ? { gateView: view } : { view }) } };
};

/** The refusal of each field a sample leaves out, and of each it gives that the schema does not declare. */
const fieldRefusals = (properties: Readonly<Record<string, unknown>>, output: Readonly<Record<string, unknown>>) => [
  ...Object.keys(properties)
    .filter((field) => !Object.hasOwn(output, field))
    .map(
      (field) =>
        ({
          of: 'output',
          node: pointerOf(field),
          reason: 'Invalid',
          message: `The output leaves out \`${field}\`, which the schema declares: give it a value, null where its schema takes one.`,
        }) satisfies Refusal,
    ),
  ...Object.keys(output)
    .filter((field) => !Object.hasOwn(properties, field))
    .map(
      (field) =>
        ({
          of: 'output',
          node: pointerOf(field),
          reason: 'Invalid',
          message: `The output gives \`${field}\`, which the schema does not declare: delete it, or declare the field.`,
        }) satisfies Refusal,
    ),
];

/** What `previewRead` answers where there is a sample to check. */
type Read = {
  readonly use: ViewPreviewAsked['use'];
  readonly output: StepOutput;
  readonly sample: 'given' | 'made';
  readonly given: Record<string, unknown>;
  /** What is refused so far. */
  readonly refusals: readonly Refusal[];
  /** The fields whose values are to be checked, each with its schema. */
  readonly fields: readonly FieldGiven[];
};

/**
 * What is asked, its sizes held and then its schema and its view judged, with the sample to check; or the answer, where a part is too long
 * or too deep, or the schema is refused, after which nothing else is read.
 * @param asked The schema, the view, what it is drawn for and the sample, as they were sent.
 */
export const previewRead = (asked: ViewPreviewAsked) => {
  const long = sizeRefusals(asked);
  if (long.length > 0) return refusing(long);
  const judged = outputJudged(asked.schema);
  if ('message' in judged)
    return refusing([{ of: 'schema', node: judged.node, reason: 'Invalid', message: `The schema ${judged.message}` }]);
  const { refusals, output } = viewRead(asked, { file: 'the schema', ...judged });
  const { properties } = output.schema;
  const given = asked.output === undefined ? sampleOf(properties, shapesOf(output)) : { ...asked.output };
  return {
    use: asked.use,
    output,
    sample: asked.output === undefined ? 'made' : 'given',
    given,
    refusals: [...refusals, ...fieldRefusals(properties, given)],
    fields: Object.entries(properties).flatMap(([name, schema]) =>
      Object.hasOwn(given, name) ? [{ name, schema, value: given[name] }] : [],
    ),
  } satisfies Read;
};

/** What the check of the sample found, as refusals. */
const faultRefusals = (faults: readonly SampleFault[], sample: Read['sample']) =>
  faults.map(({ of, field, at, said: words }) => {
    const said = words.slice(0, SAID_MOST);
    if (of === 'schema')
      return {
        of,
        node: field,
        reason: 'Uncheckable',
        message: `The schema of \`${field}\` cannot be checked with: ${said}. Mend it, or the output cannot be held to it. ${PREVIEW_ALONE}`,
      } satisfies Refusal;
    const node = pointerOf(field) + at;
    return {
      of,
      node,
      reason: sample === 'given' ? 'Invalid' : 'Unsampled',
      message:
        sample === 'given'
          ? `\`${node}\` ${said}: give it a value its schema takes.`
          : `The value made for \`${node}\` ${said}: give \`${field}\` an \`examples\` list with a value its schema takes, or send an output. ${PREVIEW_ALONE}`,
    } satisfies Refusal;
  });

/** Why a run would not take the budgets of `given`, every step they name taken as a later one, since a schema names no step. */
const budgetProblems = (step: StepSpec, given: Readonly<Record<string, unknown>>) => {
  const read = budgetFields(step).map((field) => ({ field, budgets: budgetsOf(given[field]) }));
  const undecoded = read.flatMap(({ field, budgets }) =>
    Array.isArray(budgets) ? [] : [`\`${field}\` is not read as budgets: ${budgets.error}. Mend the field.`],
  );
  const all = read.flatMap(({ budgets }) => (Array.isArray(budgets) ? budgets : []));
  const why = proposalRefusal(
    all,
    all.map(({ step: named }) => named),
  );
  return why === null ? undecoded : [...undecoded, `The budgets cannot be set: ${why}. Mend them.`];
};

/** What a run refuses of the shaped fields of `given`, each a sentence. */
const shapeProblems = (output: StepOutput, given: Record<string, unknown>) => {
  const step = stepOf(output);
  const said = closeoutOf(given);
  return [
    ...questionRefusals(step, said),
    ...budgetProblems(step, given),
    ...partsRefusals(step, said),
    ...changesRefusals(step, said),
    ...asksRefusals(step, said),
  ];
};

/** What a run refuses of the sample's shaped fields: of each field alone, by its place, else of them together, which has none. */
const shapeRefusals = (output: StepOutput, given: Record<string, unknown>) => {
  const { properties } = output.schema;
  const alone = Object.keys(shapesOf(output)).flatMap((field) => {
    const one = { ...output, schema: { ...output.schema, properties: { [field]: properties[field] ?? {} } } };
    return shapeProblems(one, given).map(
      (message) => ({ of: 'output', node: pointerOf(field), reason: 'Invalid', message }) satisfies Refusal,
    );
  });
  return alone.length > 0
    ? alone
    : shapeProblems(output, given).map((message) => ({ of: 'output', node: null, reason: 'Invalid', message }) satisfies Refusal);
};

/** What a step asks of a person, each open, with nothing of where the work a wait names stands. */
const asksOpen = (step: StepSpec, said: Closeout) =>
  stepAsksOf(step, said).map(
    (ask) =>
      ({
        name: ask.name,
        field: ask.field,
        kind: ask.kind,
        words: ask.kind === 'do' ? ask.what : waitWords(ask.on),
        why: ask.why,
        state: 'open',
        metAt: null,
        metBy: null,
        on:
          ask.kind === 'do'
            ? null
            : {
                ...ask.on,
                run: ask.on.kind === 'Run' ? ask.on.name : null,
                title: null,
                status: null,
                step: null,
                costUsd: null,
                needsYou: false,
                never: false,
                message: 'not read in a preview',
              },
        before: [],
        holds: false,
        command: null,
      }) satisfies StepAsk as StepAsk,
  );

/** The title the schema gives each of `fields`; one given none, or a blank one, is left out. */
const titlesOf = (fields: readonly string[], properties: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const schema = properties[field];
      return isObject(schema) && typeof schema.title === 'string' && schema.title.trim() !== '' ? [[field, schema.title] as const] : [];
    }),
  );

/** The view filled over the sample, with what its parts read; or the refusal of an output past what one view draws. */
const filled = ({ use, output, sample, given: whole }: Read) => {
  const step = stepOf(output);
  const fields = outputFields(step).filter((field) => field !== LOOP_REPLIES);
  const said = closeoutOf(whole);
  const { given } = declaredOutput(step, said, fields);
  const { properties } = output.schema;
  const questions = askedQuestions(step, said);
  const asks = asksOpen(step, said);
  const atGate = use === 'gate';
  const budgets = atGate ? (budgetsUnspent(proposedBudgets(step, said)) ?? null) : null;
  const listed = changeFields(step).flatMap((field) => {
    const items = changesOf(given[field]);
    return Array.isArray(items) ? items.map((item) => changeOf('', item, { declined: false, accepted: false }, undefined)) : [];
  });
  const changes = atGate && listed.length > 0 ? listed : null;
  const views = viewsOf(fields, properties, output, given, questions, {
    handed: filesHandedOf([]),
    asks: atGate
      ? {
          questions: questions.map(({ field }) => field),
          asks: [...new Set(asks.flatMap(({ kind, field }) => (kind === 'do' ? [field] : [])))],
          files: false,
          changes: changes !== null,
          budgets: budgets !== null,
        }
      : null,
  });
  const view = atGate ? views.gateView : views.view;
  if (view === undefined)
    return refusing([
      {
        of: 'output',
        node: null,
        reason: 'Undrawable',
        message: 'The output holds more than one view draws: send a smaller one, with shorter lists.',
      },
    ]);
  return {
    refusals: [],
    drawn: {
      view,
      sample,
      plain: {
        state: atGate ? 'open' : 'settled',
        data: {
          output: given,
          questions: Object.fromEntries(questions.map((asked) => [asked.field, asked.questions])),
          titles: titlesOf(
            questions.map(({ field }) => field),
            properties,
          ),
          budgets,
          changes,
          asks,
          files: [],
          owed: null,
        },
      },
    },
  } satisfies ViewPreview as ViewPreview;
};

/**
 * The preview, once its sample was checked: everything refused, or the view filled.
 * @param read What was read of the request (`previewRead`).
 * @param checked What the check of the sample found wrong, or what stopped it.
 */
export const previewAnswered = (read: Read, checked: readonly SampleFault[] | SampleStopped) => {
  const faults = typeof checked === 'string' ? [stoppedRefusal(checked)] : faultRefusals(checked, read.sample);
  const refusals = [...read.refusals, ...faults];
  if (refusals.length > 0) return refusing(refusals);
  const shaped = shapeRefusals(read.output, read.given);
  return shaped.length > 0 ? refusing(shaped) : filled(read);
};
