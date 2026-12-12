import { http, HttpResponse } from 'msw';
import { chainCardQuery, type InboxCardPage, type InboxEntry } from '@/lib/api/inbox';
import { FACTORY, unstartedCard } from './proposals';
import { onTheFloor } from './runs';

/** What a story seeds besides what it draws: each query's key and the data it holds. */
export type Seed = ReadonlyArray<readonly [readonly unknown[], unknown]>;

export const NAME = 'fix-the-typo-on-the-runs-page-k2q9';
export const TITLE = 'Fix the typo on the runs page';

/** The card's file as written, and the keys it sets. */
export const SOURCE = ['---', 'workflow: build', 'labels:', '  area: board', '---', `# ${TITLE}`, '', 'The heading says "Runs" twice.'].join('\n');

/** The card as its page reads it, filed and not started, carrying no file. */
export const card = (over: Partial<InboxCardPage> = {}) =>
  ({
    ...unstartedCard(NAME, FACTORY),
    title: TITLE,
    labels: { area: 'board', work: 'fix' },
    body: `# ${TITLE}\n\nThe heading says "Runs" twice.`,
    source: SOURCE,
    keys: [{ key: 'workflow', meaning: 'what runs the card when it is started', value: { type: 'text', text: 'build', mono: true } }],
    files: [],
    ...over,
  }) satisfies InboxCardPage;

/** A run of the card, as the run page reads it: `phase`, and its steps all in `phase` or at work on `implement`. */
export const run = (id: string, phase: 'running' | 'waiting' | 'succeeded' | 'failed', usd: number | null) => {
  const base = onTheFloor.items[0];
  const stepPhase = phase === 'running' ? 'running' : phase;
  return {
    ...base,
    metadata: { ...base.metadata, name: id },
    status: {
      ...base.status,
      phase,
      waitingOnYou: phase === 'waiting' ? base.status.waitingOnYou : [],
      cost: usd === null ? null : { usd, measured: 1, unmeasured: 0 },
      steps: base.status.steps.map((step, i) => ({ ...step, phase: i === 0 ? stepPhase : 'pending' })),
    },
  };
};

/** The card of the chain `name`, as the aside reads it. */
export const neighbour = (name: string, title: string, over: Partial<InboxEntry> = {}) =>
  [chainCardQuery(name).queryKey, { ...unstartedCard(name, FACTORY), title, ...over }] satisfies [readonly unknown[], unknown];

/** A picture the api serves, as a story's request for it is answered: a drawing, so the preview has something to show. */
export const DRAWING =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="steelblue"/><circle cx="110" cy="90" r="50" fill="gold"/></svg>';
export const FILE_ID = (n: number) => `file_${String(n).repeat(32)}`;
export const served = [
  http.get(
    '/api/namespaces/:namespace/files/:id/content',
    () => new HttpResponse(DRAWING, { headers: { 'content-type': 'image/svg+xml' } }),
  ),
];

/** The attached files of the Files stories: a note, a picture, a style sheet, a binary, a file no longer kept. */
export const FILES: InboxCardPage['files'] = [
  { name: 'notes.md', file: FILE_ID(1), mediaType: 'application/octet-stream', size: 64, inText: false, kept: true },
  { name: 'shot-of-the-runs-page-heading.png', file: FILE_ID(2), mediaType: 'image/png', size: 2048, inText: true, kept: true },
  { name: 'page.css', file: FILE_ID(3), mediaType: 'application/octet-stream', size: 90, inText: false, kept: true },
  { name: 'archive.zip', file: FILE_ID(4), mediaType: 'application/octet-stream', size: 3_000_000, inText: false, kept: true },
  { name: 'old-log.txt', file: FILE_ID(5), inText: false, kept: false },
];

/** The text of the attached files read as text. */
export const TEXTS = [
  [FILE_ID(1), '# Notes\n\nSee the **heading**.'],
  [FILE_ID(3), '.title {\n  color: inherit;\n}'],
] as const;

