/**
 * The step edit page's stand-in api and reads: the step `review` of the workflow `build`, as the page reads it from each origin, its file
 * as it is read (`CLEAN`) and as a person leaves it with three problems (`PROBLEMS`), the api's dry run and write answering for the
 * text it is sent (`editAnswers`), and the ground the page is drawn on.
 */
import { createElement, type ReactNode } from 'react';
import { EditorView } from '@codemirror/view';
import { waitFor } from 'storybook/test';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { DefinitionOrigin, FactorySettings, StatusCause, Workflow } from 'objects';
import { stepQuery, workflowQuery, writtenStepOf, type WorkflowListing } from '../../src/lib/api/workflows';
import { REVIEW } from './stepPage';
import { settingsReads } from './factorySettings';
import { BUILD } from './workflows';
import { FACTORY, proposal, seeded } from './proposals';
import { refusal } from './refusal';

/** Where the page is read: the stories' factory. */
export const PLACE = { factory: FACTORY };

/** The step's file as it is read: a clean one. */
export const CLEAN = [
  '---',
  'kind: step',
  'agent: reviewer',
  'model: sonnet',
  'effort: high',
  '---',
  'Read the change against its plan, and pass it or ask for another round.',
  '',
].join('\n');

/** The same file with three problems, on its lines 5, 6 and 7. */
export const PROBLEMS = [
  '---',
  'kind: step',
  'agent: reviewer',
  'model: sonnet',
  'consumes: specs',
  'effort: medum',
  'retry: 2',
  '---',
  'Read the change against its plan, and pass it or ask for another round.',
  '',
].join('\n');

/** The folder's step files: each step's own, the reviewer's the text `review` is given. */
const sourcesOf = (review: string) => [
  { path: 'WORKFLOW.md', text: '---\ndescription: An intent to main.\n---\n' },
  ...BUILD.steps.map(({ name }) => ({ path: `${name}.md`, text: name === 'review' ? review : '---\nkind: step\n---\n' })),
];

/**
 * The workflow `build` as the page reads it from `from`.
 * @param from The origin it is read from.
 * @param review The text of `review.md` in it.
 * @param version The version it is read at.
 * @param savesApproved Whether the api's read says the caller's own save would be approved; left out, the api says nothing.
 */
export const workflowFrom = (from: DefinitionOrigin, review = CLEAN, version = 'v-1', savesApproved?: boolean) =>
  ({
    ...BUILD,
    from,
    version,
    ...(savesApproved === undefined ? {} : { savesApproved }),
    sources: sourcesOf(review),
    nodes: BUILD.steps.map((step) => ({ name: step.name, keys: { kind: 'step' } })),
  }) satisfies WorkflowListing;

/** The proposal a factory's save names as `savedAs`, and the one a Propose files. */
export const SAVED_AS = 'person-k3j9d';

/** The Workflow object the api serves for `listing`, its `review` note as `note`. */
const objectOf = (listing: WorkflowListing, note = 'Read it.', savedAs?: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Workflow',
    metadata: { name: listing.name, namespace: 'default', creationTimestamp: '2026-10-01T00:00:00.000Z', resourceVersion: listing.version },
    spec: {
      description: listing.description ?? '',
      nodes: listing.steps.map((step) => ({ ...writtenStepOf(step), body: step.name === 'review' ? note : '' })),
    },
    status: {
      origin: listing.from,
      ...(listing.savesApproved === undefined ? {} : { savesApproved: listing.savesApproved }),
      ...(savedAs === undefined ? {} : { savedAs }),
      dir: listing.dir,
      graph: listing.graph,
      steps: listing.steps.map((step) => ({ ...step, output: step.output ?? null })),
      schemas: listing.schemas,
      sources: listing.sources ?? [],
      settings: {},
      folderTeam: listing.folderTeam,
      error: listing.error,
      unfilled: listing.unfilled,
    },
  }) satisfies Workflow;

/**
 * What the stand-in api was sent: each write of the workflow, by the route it took (the library's write, a factory's save, a proposal's
 * filing), with whether it was a dry run and the text of `review.md` it carried.
 */
export type Sent = { route: 'library' | 'save' | 'proposal'; dry: boolean; review: string };

/** The problems of a text of `review.md`: each line the check finds wrong, with the cause the api answers for it. */
const causesOf = (text: string) => {
  const causes: StatusCause[] = [];
  text.split('\n').forEach((line, at) => {
    if (line.startsWith('consumes: specs'))
      causes.push({ reason: 'FieldValueInvalid', field: 'steps[review].consumes', message: 'review: reads `specs`, which no node produces.', line: at + 1, column: 11, fix: 'spec' });
    if (line.startsWith('effort: medum'))
      causes.push({ reason: 'FieldValueNotSupported', field: 'steps[review].effort', message: '`medum` is no effort claude knows: one of low, medium, high, xhigh, max.', line: at + 1, column: 9, fix: 'medium' });
    if (line.startsWith('retry:'))
      causes.push({ reason: 'FieldValueNotSupported', field: 'steps[review].retry', message: 'review: `retry` is not a key a node has.', line: at + 1, column: 1, fix: 'retries' });
  });
  return causes;
};

/**
 * The api as the edit page asks it: a dry run of the write answers 422 with the problems of the text it carries (none: 200), or 409 with
 * `stale`; the write answers the workflow at the next version; a read answers the workflow as `theirs` is. Each write is pushed to `sent`.
 * @param sent Where each write is noted, newest last.
 * @param options Whether the workflow changed since it was read (`stale`), the text of `review.md` as it is now (`theirs`), and the origin
 *   and the `savesApproved` the reads of it answer (`from`, `savesApproved`).
 */
export const editAnswers = (
  sent: Sent[],
  options: { stale?: boolean; theirs?: string; from?: DefinitionOrigin; savesApproved?: boolean } = {},
) => {
  const from = options.from ?? 'user';
  const taken = async (request: Request, route: Sent['route']) => {
    const body = (await request.json()) as {
      spec?: { nodes: { name: string; file: string }[] };
      objects?: { spec: { nodes: { name: string; file: string }[] } }[];
    };
    const nodes = body.spec?.nodes ?? body.objects?.[0]?.spec.nodes ?? [];
    const review = nodes.find((node) => node.name === 'review')?.file ?? '';
    const dry = new URL(request.url).searchParams.get('dryRun') === 'All';
    sent.push({ route, dry, review });
    if (options.stale) return { review, dry, refused: HttpResponse.json(refusal(409, 'build changed since it was read.'), { status: 409 }) };
    const causes = causesOf(review);
    return {
      review,
      dry,
      refused:
        causes.length > 0 ? HttpResponse.json(refusal(422, 'review.md has problems.', { causes }), { status: 422 }) : undefined,
    };
  };
  return [
  http.put('/api/workflows/:name', async ({ request }) => {
    const { review, dry, refused } = await taken(request, 'library');
    if (refused) return refused;
    const note = review.split('---\n').at(-1) ?? '';
    return HttpResponse.json(objectOf(workflowFrom('user', review, dry ? 'v-1' : 'v-2'), note));
  }),
  http.put('/api/namespaces/:namespace/workflows/:name', async ({ request }) => {
    const { review, dry, refused } = await taken(request, 'save');
    if (refused) return refused;
    const note = review.split('---\n').at(-1) ?? '';
    return HttpResponse.json(objectOf(workflowFrom(from, review, dry ? 'v-1' : 'v-2', options.savesApproved), note, dry ? undefined : SAVED_AS));
  }),
  http.post('/api/namespaces/:namespace/proposals', async ({ request }) => {
    const { refused } = await taken(request, 'proposal');
    if (refused) return refused;
    return HttpResponse.json(proposal(SAVED_AS, 'waiting'), { status: 201 });
  }),
  http.get('/api/namespaces/:namespace/workflows/:name/steps/:step', () =>
    HttpResponse.json({ ...REVIEW, from, source: options.theirs ?? CLEAN }),
  ),
  http.get('/api/namespaces/:namespace/workflows/:name', () =>
    HttpResponse.json(objectOf(workflowFrom(from, options.theirs ?? CLEAN, 'v-9', options.savesApproved))),
  ),
  ];
};

/**
 * The step edit page's ground: a column `width` wide, the workflow read from `from` with `review` as `text`, its reads seeded.
 * @param props.from The origin the workflow is read from.
 * @param props.width The column's width in pixels.
 * @param props.text The text of `review.md` as it is read.
 * @param props.savesApproved What the api's read says of the caller's own save; left out, nothing.
 * @param props.settings The factory's settings, as the page reads them; none leaves them unread.
 * @param props.children The page.
 */
export function EditGround({
  from,
  width,
  text = CLEAN,
  savesApproved,
  settings,
  children,
}: {
  from: DefinitionOrigin;
  width: number;
  text?: string;
  savesApproved?: boolean;
  settings?: FactorySettings;
  children: ReactNode;
}) {
  const client = seeded([
    [stepQuery(from, 'build', 'review', PLACE).queryKey, { ...REVIEW, from, source: text }],
    [workflowQuery(from, 'build', PLACE).queryKey, workflowFrom(from, text, 'v-1', savesApproved)],
    ...(settings === undefined ? [] : settingsReads(settings)),
  ]);
  return createElement(QueryClientProvider, { client }, createElement('div', { className: '@container/page', style: { width }, 'data-ground': '' }, children));
}

/** Replaces the text of the editor, as typing does: the page reads it as a change a person made. */
export const typeInto = async (canvasElement: HTMLElement, text: string) => {
  const content = await waitFor(
    () => {
      const found = canvasElement.querySelector<HTMLElement>('.cm-content');
      if (!found) throw new Error('the editor is not drawn yet');
      return found;
    },
    { timeout: 10000 },
  );
  const view = EditorView.findFromDOM(canvasElement)!;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
  return content;
};
