/**
 * The view catalog as the api serves it, cut to a few of its parts and shapes (`viewCatalog`), and two views a form's boxes hold: one that
 * reads (`GOOD_VIEW`) and one that names a part the catalog lacks (`WRONG_VIEW`), with the dry run that refuses it (`refusedView`) and
 * the one that takes it (`cleanDraft`); and the api's preview of a view: a closeout (`CLOSEOUT_PREVIEW`), a gate that asks a question and
 * a budget (`GATE_PREVIEW`) and a sample refused (`SAMPLE_REFUSED`), as they are drawn (`shownAs`) and as the api
 * answers them (`previewAnswers`).
 */
import { http, HttpResponse } from 'msw';
import type { SelfSubjectAccessReviewSpec, ViewCatalog, ViewPreview, ViewPreviewAsked } from 'objects';
import type { PreviewShown } from '../../src/lib/useViewPreview';
import type { DraftChecked, ViewKey } from '../../src/lib/viewCheck';

/** The props of a part as a JSON Schema: each of `properties` required. */
const propsOf = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const TEXT = { type: 'string' };

/** The catalog, cut: the two that hold others, three that show a value, and two that Nemia alone draws. */
export const viewCatalog: ViewCatalog = {
  parts: [
    { part: 'Stack', said: 'Its children in a column.', written: true, holds: true, props: propsOf({}) },
    { part: 'Group', said: 'Its children in a column, under a title.', written: true, holds: true, props: propsOf({ title: TEXT }) },
    { part: 'Prose', said: 'A text, read as markdown.', written: true, holds: false, props: propsOf({ text: TEXT }) },
    {
      part: 'Count',
      said: 'How many items a list holds, in words.',
      written: true,
      holds: false,
      props: propsOf({ items: { type: 'array', items: {} }, one: TEXT, many: TEXT }),
    },
    { part: 'ChangedFiles', said: 'The files a gate has to accept.', written: true, holds: false, props: propsOf({}) },
    { part: 'Questions', said: 'Questions for a person, each with its options.', written: false, holds: false, props: propsOf({ field: TEXT }) },
    { part: 'Budgets', said: 'The budgets a step proposes.', written: false, holds: false, props: propsOf({}) },
  ],
  shapes: [
    { shape: 'questions', said: 'Questions for a person, each with its options.', part: 'Questions', schema: { type: 'array' } },
    { shape: 'budgets', said: 'The budgets a step proposes for the steps after it.', part: 'Budgets', schema: { type: 'array' } },
  ],
};

/** A view of one element, a part named `type` that places the field `field`, as a person writes it. */
const viewOf = (type: string, field: string) =>
  JSON.stringify({ root: 'root', elements: { root: { type, props: {}, children: [`field:${field}`] } } }, null, 2);

/** A view the catalog takes. */
export const GOOD_VIEW = viewOf('Stack', 'notes');

/** A view that names a part there is none of, and a field its schema lacks. */
export const WRONG_VIEW = viewOf('Column', 'notez');

/**
 * The dry run that refuses a view, as the api answers it.
 * @param key Which view is refused.
 * @param step The step that names it; null for an agent's.
 */
export const refusedView = (key: ViewKey, step: string | null) =>
  ({
    kind: 'refused',
    message: 'The draft is refused.',
    causes: [
      {
        reason: 'FieldValueInvalid',
        field: step === null ? key : `steps[${step}].${key}`,
        message: `The node \`root\` is a \`Column\`, which is no part of the catalog. Write one it has: \`Stack\`, \`Group\`, \`Prose\`, \`Count\`.`,
      },
      {
        reason: 'FieldValueInvalid',
        field: step === null ? key : `steps[${step}].${key}`,
        message: 'The node `root` lists `field:notez`, which its schema does not declare. Correct the name.',
      },
    ],
  }) satisfies DraftChecked as DraftChecked;

/** The output schema the views here place the fields of. */
export const NOTES_SCHEMA = {
  type: 'object',
  properties: { notes: { type: 'string' }, files: { type: 'array', items: { type: 'string' } } },
  required: ['notes', 'files'],
  additionalProperties: false,
};

/**
 * The dry run that takes a draft, as the forms read it.
 * @param name Whose output it answers: the step's name, or the agent's.
 */
export const cleanDraft = (name: string) => ({ kind: 'clean', outputs: { [name]: NOTES_SCHEMA } }) satisfies DraftChecked as DraftChecked;

/** The question a gate's sample asks. */
const QUESTION = {
  title: 'Which option should it take?',
  body: 'What you need to know to choose, and what depends on it.',
  options: [
    { label: 'The first', meaning: 'What choosing it does, and what it costs.' },
    { label: 'The second', meaning: 'What choosing this one does instead.' },
  ],
  recommended: 'The first',
  multiple: false,
};

/** The budget a gate's sample proposes. */
const BUDGET = { step: 'next-step', usd: 5, why: 'What like steps cost, and what this work adds.' };

/** A closeout's view, filled with values Nemia makes. */
export const CLOSEOUT_PREVIEW: ViewPreview = {
  refusals: [],
  drawn: {
    view: {
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:notes', 'field:files'] },
        'field:notes': { type: 'Prose', props: { text: { $state: '/output/notes' } }, children: [] },
        'field:files': { type: 'List', props: { items: { $state: '/output/files' } }, children: [] },
      },
      source: 'authored',
    },
    sample: 'made',
    plain: {
      state: 'settled',
      data: {
        output: { notes: 'Sample notes', files: ['Sample files'] },
        questions: {},
        titles: {},
        budgets: null,
        changes: null,
        asks: [],
        files: [],
        owed: null,
      },
    },
  },
};

/** A gate's view, filled with values Nemia makes: it asks a question and a budget. */
export const GATE_PREVIEW: ViewPreview = {
  refusals: [],
  drawn: {
    view: {
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:questions', 'field:budgets'] },
        'field:questions': { type: 'Questions', props: { field: 'questions' }, children: [] },
        'field:budgets': { type: 'Budgets', props: {}, children: [] },
      },
      source: 'authored',
    },
    sample: 'made',
    plain: {
      state: 'open',
      data: {
        output: { questions: [QUESTION], budgets: [BUDGET] },
        questions: { questions: [QUESTION] },
        titles: {},
        budgets: {
          from: 'proposed',
          steps: [{ ...BUDGET, said: '$5.00', workflow: null, above: false, measured: null, spent: 0 }],
          said: 'at most $5.00 under these caps',
          spent: { usd: 0, said: '$0.00' },
          rest: { usd: 0, uncapped: [] },
        },
        changes: null,
        asks: [],
        files: [],
        owed: null,
      },
    },
  },
};

/** What the preview refuses of a sample: a field of the wrong kind. */
export const SAMPLE_REFUSED: ViewPreview = {
  refusals: [{ of: 'output', node: '/notes', reason: 'Invalid', message: '`/notes` must be string: give it a value its schema takes.' }],
  drawn: null,
};

/**
 * A preview as a part draws it: the drawing of the view as it is now, and nothing refused, but for what `over` says.
 * @param preview What the api answered.
 * @param over What stands otherwise.
 */
export const shownAs = (preview: ViewPreview, over: Partial<PreviewShown> = {}) =>
  ({ stand: 'now', drawn: preview.drawn, refusals: preview.refusals, error: null, barred: false, ...over }) satisfies PreviewShown as PreviewShown;

/**
 * The api's answers to a part that previews a view: whether the person may, and the preview by what the view is drawn for.
 * @param over.may Whether the roles let the person preview; they do for none given.
 * @param over.heard Hears what each preview is asked with.
 * @param over.held What a preview waits on before it answers; none for none given.
 */
export const previewAnswers = ({
  may = true,
  heard = () => undefined,
  held = () => undefined,
}: {
  may?: boolean;
  heard?: (asked: ViewPreviewAsked) => void;
  held?: (asked: ViewPreviewAsked) => Promise<void> | undefined;
} = {}) => [
  http.post('/api/selfsubjectaccessreviews', async ({ request }) => {
    const { spec } = (await request.json()) as { spec: SelfSubjectAccessReviewSpec };
    const decisions = spec.resourceAttributes.map(() => ({
      allowed: may,
      reason: may ? 'RoleGrants' : 'NoRole',
      roles: [],
      incomplete: false,
    }));
    const userInfo = { username: 'ann', groups: ['system:authenticated'] };
    return HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'SelfSubjectAccessReview', spec, status: { userInfo, decisions } });
  }),
  http.post('/api/view-previews', async ({ request }) => {
    const asked = (await request.json()) as ViewPreviewAsked;
    heard(asked);
    await held(asked);
    if (typeof asked.output?.notes === 'number') return HttpResponse.json(SAMPLE_REFUSED);
    return HttpResponse.json(asked.use === 'gate' ? GATE_PREVIEW : CLOSEOUT_PREVIEW);
  }),
];
