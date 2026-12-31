/**
 * The files a step handed on, as the api serves them, and what each text holds: four changes, each a before and an after, a picture alone,
 * a note, a log, a JSON, an archive, a file Nemia removed, two whose bytes were lost and a path the api does not serve.
 */
import type { StepArtifact } from '../src/facts/closeoutParts.ts';
import { LONG_LOG, LONG_NOTE, PAGE_BEFORE, PAGE_GROWN, PAGE_PICTURE, PHONE_PICTURE } from './grounds.ts';

/** The run and the step they are of. */
export const HANDED_BY = { run: 'r-1', step: 'design' } as const;

/** Where the api serves the step's file `rel`. */
const servedAt = (rel: string) => `/api/runs/${HANDED_BY.run}/steps/${HANDED_BY.step}/files/${encodeURIComponent(rel)}`;

/** The step's file `rel`, served at `url`. */
const served = (rel: string, kind: 'image' | 'text' | 'other', size: number, url = servedAt(rel)) => ({
  path: `/wf/runs/${HANDED_BY.run}/artifacts/${HANDED_BY.step}/${rel}`,
  relativePath: rel,
  state: 'kept' as const,
  name: rel,
  url,
  kind,
  size,
});

/** A change as the closeout named it: its before, then its after with what the step said of it. */
const change = (stem: string, before: string, after: string, says?: string) => {
  const [was, is] = [`${stem}-before.png`, `${stem}-after.png`];
  return [
    { ...served(was, 'image', 48_213, before), beforeOf: is },
    {
      ...served(is, 'image', 51_002, after),
      ...(says === undefined ? {} : { says }),
      before: { path: was, from: 'closeout' as const, url: before },
    },
  ];
};

/** Four changes, eight pictures. */
export const CHANGES: StepArtifact[] = [
  ...change('page-at-rest', PAGE_BEFORE, PAGE_PICTURE, 'The panel is gone, and the one action stands under the cards.'),
  ...change('page-open', PAGE_BEFORE, PAGE_GROWN),
  ...change('page-narrow', PHONE_PICTURE, PHONE_PICTURE),
  ...change('page-wide', PAGE_PICTURE, PAGE_GROWN),
];

const NOTE = served('notes.md', 'text', 9_120);
const LOG = served('check.log', 'text', 52_400);
/** JSON, which a panel leaves to a chip. */
export const FINDINGS = served('findings.json', 'text', 48);

/** The step's file `rel`, its bytes gone. */
const gone = (rel: string, state: 'removed' | 'lost', kind: 'image' | 'text' | 'other', size: number | null) => ({
  path: `/wf/runs/${HANDED_BY.run}/artifacts/${HANDED_BY.step}/${rel}`,
  relativePath: rel,
  state,
  name: rel,
  kind,
  size,
});

/** One removed, one lost under a name longer than a column, and one lost whose size was never known. */
export const GONE: StepArtifact[] = [
  gone('old/shot.png', 'removed', 'image', 3_565_158),
  gone('logs/the-first-try-of-the-session-as-it-was-printed-whole.log', 'lost', 'text', 52_400),
  gone('draft.md', 'lost', 'text', null),
];

/** The files whose bytes no viewer draws, or that are no longer served. */
const REST: StepArtifact[] = [served('trace.zip', 'other', 2_400_000), ...GONE, { path: 'RESPONSE.md' }];

/** Files in folders of the step's own, among them a name longer than any chip. */
export const LONG_NAMED = served(
  'shots/wide/the-files-of-a-step-opened-from-its-panel-at-1440-pixels-dark.png',
  'image',
  182_440,
  PAGE_GROWN,
) satisfies StepArtifact;
export const IN_FOLDERS: StepArtifact[] = [
  LONG_NAMED,
  served('shots/a-phone.png', 'image', 20_114, PHONE_PICTURE),
  ...Array.from({ length: 24 }, (_, at) => served(`logs/try-1/part-${String(at + 1).padStart(2, '0')}.log`, 'text', 1_000 + at * 731)),
];

/** One file of every kind, a text named before the pictures. */
export const EVERY_KIND: StepArtifact[] = [
  NOTE,
  FINDINGS,
  ...change('page-at-rest', PAGE_BEFORE, PAGE_PICTURE, 'The panel is gone, and the one action stands under the cards.'),
  served('inbox-narrow.png', 'image', 20_114, PHONE_PICTURE),
  LOG,
  ...REST,
];

/** What each text holds, by where the api serves it. */
export const TEXTS = [
  [NOTE.url, LONG_NOTE],
  [LOG.url, LONG_LOG],
  [FINDINGS.url, '{"widgets":11,"drawn":true}'],
] as const;
