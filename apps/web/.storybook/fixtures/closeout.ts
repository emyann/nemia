/**
 * The closeouts the closeout stories read (`components/closeout`): a step that produces a thing, a step that takes it, and what the first
 * gave, as the step part's model has it (`stepPartOf`), whatever the step's name.
 */
import type { StepCloseout } from '../../src/lib/api/tries';
import type { RunDetail, StepView } from '../../src/lib/runView';
import { stepPartOf } from '../../src/lib/stepPart';
import { CODES, NOW, PLAN, runOf, stepOf, tryOf } from './steps';

/** A step as a run freezes it: what it consumes and produces, and the fields it declares. */
const frozen = (name: string, consumes: string[], produces: string | null, fields: { name: string; shape: null }[]) => ({
  name,
  after: [],
  consumes,
  produces,
  fields,
  loop: null,
  rounds: null,
  harness: null,
  model: null,
  effort: null,
  context: null,
  place: null,
  resume: null,
  fence: null,
  sandbox: null,
  tools: null,
  deadlineSeconds: null,
  agent: 'writer',
});

/** What the step `design` of the closeout stories gives: a goal, six constraints, three changes, a verdict, and one link. */
const SPEC_OUTPUT = {
  goal: "Any step's closeout is read on the board by its own declared fields, never by the step's name. The digest says it in a few lines, and the reader opens it whole: every field, one part at a time, so a long spec is read in its own parts and never as one wall of text.",
  constraints: ['Nothing reads a name.', 'One component system.', 'Responsive from 360 px.', 'Nothing new moves.', 'Words are few.', 'Leave nothing dead.'],
  changes: [
    { path: 'src/lib/closeoutDigest.ts', why: 'the pure decisions' },
    { path: 'src/components/closeout/CloseoutDigest.tsx', why: 'the digest' },
    { path: 'src/components/closeout/CloseoutReader.tsx', why: 'the reader' },
  ],
  risks: [],
  handsOver: 'spec',
};

const SPEC_SCHEMA = {
  goal: { type: 'string' },
  constraints: { type: 'array', items: { type: 'string' } },
  changes: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, why: { type: 'string' } } } },
  risks: { type: 'array', items: { type: 'string' } },
  decisions: { type: 'array', items: { type: 'string' } },
  handsOver: { type: 'string', enum: ['spec', 'questions'] },
};

/** The step that takes what design makes. */
const taker = () => ({ ...stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]), name: 'implement', spec: frozen('implement', ['spec'], null, []) });

/**
 * A run whose step `design` makes the thing `spec` with the closeout `output` and the links `values`, and one step that takes it; `thing`
 * null makes it a step that declares none, `replies` are what its closeout answered, and `artifacts` the files it named.
 */
export function closeoutRun({
  output = SPEC_OUTPUT,
  values = [],
  replies = null,
  thing = 'spec',
  schema = SPEC_SCHEMA,
  shapes = { handsOver: 'words' },
  questions = [],
  artifacts = [],
  view,
}: {
  output?: Record<string, unknown>;
  values?: StepCloseout['values'];
  replies?: Record<string, unknown>[] | null;
  thing?: string | null;
  schema?: Record<string, unknown>;
  shapes?: Record<string, string>;
  questions?: StepCloseout['questions'];
  artifacts?: StepCloseout['artifacts'];
  view?: unknown;
} = {}) {
  const closeout = {
    ...PLAN,
    output,
    schema,
    values,
    replies,
    artifacts,
    shapes,
    questions,
    ...(view === undefined ? {} : { view }),
  } as unknown as StepCloseout;
  const base = stepOf(CODES.done, [tryOf(1, CODES.done, true, closeout)]);
  const design = {
    ...base,
    spec: frozen(
      'design',
      [],
      thing,
      Object.keys(schema).map((name) => ({ name, shape: null })),
    ),
  } as StepView;
  const run: RunDetail = { ...runOf(design), steps: [design, taker()] };
  const part = stepPartOf(run, 'design', NOW);
  if (part.gave === 'none') throw new Error('the fixture gave nothing');
  return { step: design, gave: part.gave };
}

/** A link a step handed on. */
export const PR = { name: 'pr', value: 'https://example.test/pr/1', link: 'https://example.test/pr/1' };

/** What an intent gives: a title, what it proposes, and one field it left open, a question. */
export const INTENT = {
  output: {
    title: 'Read any step\'s closeout by its own fields',
    proposedOutcome: 'A person reads what a step made, one part at a time, whatever the step is.',
    handsOver: 'intent',
    open: [{ title: 'Which field leads?', body: 'The digest shows one.', options: [{ label: 'first', meaning: 'The first prose field.' }, { label: 'marked', meaning: 'A field the schema marks.' }], recommended: 'first', multiple: false }],
  },
  schema: {
    title: { type: 'string' },
    proposedOutcome: { type: 'string' },
    handsOver: { type: 'string', enum: ['intent', 'questions'] },
    open: { type: 'array' },
  },
  shapes: { handsOver: 'words', open: 'questions' },
  questions: [
    {
      field: 'open',
      questions: [
        {
          title: 'Which field leads?',
          body: 'The digest shows one.',
          options: [
            { label: 'first', meaning: 'The first prose field.' },
            { label: 'marked', meaning: 'A field the schema marks.' },
          ],
          recommended: 'first',
          multiple: false,
        },
      ],
    },
  ],
};
