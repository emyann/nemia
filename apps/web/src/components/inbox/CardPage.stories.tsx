import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, within } from 'storybook/test';
import { cardFileTextQuery, cardQuery, chainCardQuery, type InboxCardPage, type InboxEntry } from '@/lib/api/inbox';
import { factoriesQuery } from '@/lib/api/factories';
import { ReadRefusal } from '@/lib/api/read';
import { runObjectQuery } from '@/lib/api/run';
import { factoryView, FACTORY, seeded, unstartedCard } from '../../../.storybook/fixtures/proposals';
import { onTheFloor } from '../../../.storybook/fixtures/runs';
import { settled } from '../../../.storybook/play';
import { CardPage } from './CardPage';

const NAME = 'fix-the-typo-on-the-runs-page-k2q9';
const TITLE = 'Fix the typo on the runs page';

/** The card's file as written, and the keys it sets. */
const SOURCE = ['---', 'workflow: build', 'labels:', '  area: board', '---', `# ${TITLE}`, '', 'The heading says "Runs" twice.'].join('\n');

/** The card as its page reads it, filed and not started, carrying no file. */
const card = (over: Partial<InboxCardPage> = {}) =>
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
const run = (id: string, phase: 'running' | 'waiting' | 'succeeded' | 'failed', usd: number | null) => {
  const base = onTheFloor.items[0];
  const stepPhase = phase === 'running' ? 'running' : phase;
  return {
    ...base,
    metadata: { ...base.metadata, name: id },
    status: {
      ...base.status,
      phase,
      cost: usd === null ? null : { usd, measured: 1, unmeasured: 0 },
      steps: base.status.steps.map((step, i) => ({ ...step, phase: i === 0 ? stepPhase : 'pending' })),
    },
  };
};

/** The card of the chain `name`, as the aside reads it. */
const neighbour = (name: string, title: string, over: Partial<InboxEntry> = {}) =>
  [chainCardQuery(name).queryKey, { ...unstartedCard(name, FACTORY), title, ...over }] satisfies [readonly unknown[], unknown];

/** What a story seeds besides the card: its runs and neighbours. */
type Seed = ReadonlyArray<readonly [readonly unknown[], unknown]>;

/** The page over `page` at `width`, every read answered from the seed. */
const drawn = (
  page: InboxCardPage,
  { width = 1040, seed = [], tab, file }: { width?: number; seed?: Seed; tab?: 'files'; file?: string } = {},
) => {
  const client = seeded([[factoriesQuery.queryKey, [factoryView(FACTORY)]], [cardQuery(page.name).queryKey, page], ...seed]);
  return (
    <QueryClientProvider client={client}>
      <div className="@container/page" style={{ width }}>
        <CardPage name={page.name} tab={tab} file={file} />
      </div>
    </QueryClientProvider>
  );
};

/** A picture the api serves, as a story's request for it is answered: a drawing, so the preview has something to show. */
const DRAWING =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#6b7fd7"/><circle cx="110" cy="90" r="50" fill="#f2c94c"/></svg>';
const FILE_ID = (n: number) => `file_${String(n).repeat(32)}`;
const served = [
  http.get(
    '/api/namespaces/:namespace/files/:id/content',
    () => new HttpResponse(DRAWING, { headers: { 'content-type': 'image/svg+xml' } }),
  ),
];

/**
 * An inbox card's page, one story a state: filed, working, waiting and done, a refused start, a card that does not read, a card sent
 * back, the Files tab on each form a file opens as, and the page at 360 and at 1600 pixels.
 */
const meta: Meta<typeof CardPage> = {
  title: 'Pages/Card',
  component: CardPage,
  args: { name: NAME },
  parameters: { msw: { handlers: served } },
};
export default meta;

type Story = StoryObj<typeof CardPage>;

/** A filed card: its title, its one filled Start, its menu without Edit, its file, and no aside and no count beside Files. */
export const Filed: Story = {
  render: () => drawn(card()),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('heading', { level: 1 })).toHaveTextContent(TITLE);
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(page.queryByRole('link', { name: 'Open run' })).toBeNull();
    await expect(canvasElement.querySelector('[data-card-state]')).toBeNull();
    await expect(page.queryByRole('complementary', { name: 'Runs and chain' })).toBeNull();
    await expect(page.getByRole('tab', { name: 'Files' })).toBeVisible();
    await userEvent.click(page.getByRole('button', { name: `More actions on ${NAME}` }));
    await expect(within(document.body).queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    await settled(canvasElement);
  },
};

/** A card whose run is at work: its Open run, outlined, no Start, and the run in the aside, at its step. */
export const Working: Story = {
  render: () =>
    drawn(card({ state: 'running', phase: 'working', startedAs: ['fix-it-r1'], filedAt: '2026-12-01T09:00:00.000Z' }), {
      seed: [[runObjectQuery('fix-it-r1').queryKey, run('fix-it-r1', 'running', 2.4)]],
    }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('link', { name: 'Open run' })).toBeVisible();
    await expect(page.queryByRole('button', { name: 'Start' })).toBeNull();
    await expect(canvasElement.querySelector('[data-card-run="fix-it-r1"]')).toHaveTextContent('at ');
    await settled(canvasElement);
  },
};

/** A card whose run waits on its person: Open run, and the aside says where it waits. */
export const Waiting: Story = {
  render: () =>
    drawn(card({ state: 'waiting', phase: 'waiting', startedAs: ['fix-it-r1'] }), {
      seed: [[runObjectQuery('fix-it-r1').queryKey, run('fix-it-r1', 'waiting', 3.1)]],
    }),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-card-run="fix-it-r1"]')).toHaveTextContent('waits on you at');
    await settled(canvasElement);
  },
};

/** A card whose run ended: no action at all, the runs and the chain in the aside, a run that does not read said in its own words. */
export const Done: Story = {
  render: () => {
    const page = card({
      state: 'succeeded',
      phase: 'done',
      startedAs: ['fix-it-r1', 'fix-it-r2'],
      after: ['write-the-brief-q1a1'],
      followedBy: ['ship-it-z9y8', 'gone-card-x1x1'],
      sentBackBy: ['route-it-s1s1'],
    });
    const client = seeded([
      [factoriesQuery.queryKey, [factoryView(FACTORY)]],
      [cardQuery(page.name).queryKey, page],
      [runObjectQuery('fix-it-r1').queryKey, run('fix-it-r1', 'succeeded', 5.02)],
      neighbour('write-the-brief-q1a1', 'Write the brief', { state: 'succeeded', phase: 'done' }),
      neighbour('ship-it-z9y8', 'Ship it', { state: 'filed' }),
      [chainCardQuery('gone-card-x1x1').queryKey, null],
    ]);
    client
      .getQueryCache()
      .build(client, runObjectQuery('fix-it-r2'))
      .setState({
        status: 'error',
        fetchStatus: 'idle',
        error: new ReadRefusal('The run could not be read: its step files are unreadable.', 502),
        errorUpdateCount: 1,
        errorUpdatedAt: Date.now(),
      });
    return (
      <QueryClientProvider client={client}>
        <div className="@container/page" style={{ width: 1040 }}>
          <CardPage name={page.name} />
        </div>
      </QueryClientProvider>
    );
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.queryByRole('button', { name: 'Start' })).toBeNull();
    await expect(page.queryByRole('link', { name: 'Open run' })).toBeNull();
    const broken = canvasElement.querySelector('[data-card-run="fix-it-r2"]')!;
    await expect(broken).toHaveTextContent('its step files are unreadable');
    await expect(broken.querySelector('[data-card-state]')).toBeNull();
    await expect(canvasElement.querySelector('[data-card-chain="gone-card-x1x1"]')).toHaveTextContent('not read');
    await expect(page.getByRole('link', { name: 'Ship it' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** A queued card whose start was refused: no primary action, the refusal's words under the header, and Start now in the menu. */
export const Refused: Story = {
  render: () =>
    drawn(
      card({
        state: 'refused',
        queued: { at: '2026-12-01T09:00:00.000Z', place: 1 },
        tried: { at: '2026-12-01T09:05:00.000Z', repo: '/work/nemia', why: 'its workflow names no repository', refused: true },
      }),
    ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: 'Start' })).toBeNull();
    await expect(canvasElement.querySelector('[data-tried="refused"]')).toBeVisible();
    await settled(canvasElement);
  },
};

/** An entry that does not read as a card: why, and its source alone, with no keys and no Start. */
export const NotACard: Story = {
  render: () => drawn(card({ error: 'no workflow: name one in the first lines', keys: null, body: null, title: null })),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByText('Does not read as a card, so it cannot start:')).toBeVisible();
    await expect(canvasElement.querySelector('[data-file-view] [data-key]')).toBeNull();
    await expect(page.queryByRole('button', { name: 'Start' })).toBeNull();
    await settled(canvasElement);
  },
};

/** A card the run sent back to the inbox, in the aside. */
export const SentBack: Story = {
  render: () => drawn(card({ sentBackBy: ['route-it-s1s1'] })),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: 'route-it-s1s1' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** The attached files of the Files stories: a note, a picture, a style sheet, a binary, a file no longer kept. */
const FILES: InboxCardPage['files'] = [
  { name: 'notes.md', file: FILE_ID(1), mediaType: 'application/octet-stream', size: 64, inText: false, kept: true },
  { name: 'shot-of-the-runs-page-heading.png', file: FILE_ID(2), mediaType: 'image/png', size: 2048, inText: true, kept: true },
  { name: 'page.css', file: FILE_ID(3), mediaType: 'application/octet-stream', size: 90, inText: false, kept: true },
  { name: 'archive.zip', file: FILE_ID(4), mediaType: 'application/octet-stream', size: 3_000_000, inText: false, kept: true },
  { name: 'old-log.txt', file: FILE_ID(5), inText: false, kept: false },
];

/** The text of the attached files read as text. */
const TEXTS = [
  [FILE_ID(1), '# Notes\n\nSee the **heading**.'],
  [FILE_ID(3), '.title {\n  color: #1a1a1a;\n}'],
] as const;

/** The page on the Files tab, `file` open, with the files' text seeded. */
const filesOf = (file: string | undefined, over: Partial<InboxCardPage> = {}, width = 1040) => {
  const page = card({ files: FILES, ...over });
  return drawn(page, { tab: 'files', file, width, seed: TEXTS.map(([id, text]) => [cardFileTextQuery(page, id).queryKey, text] as const) });
};

/** The Files tab on the card's own file: the tree with its attached files, a count on the tab, the drop zone under it, Remove on none. */
export const FilesTree: Story = {
  render: () => filesOf(undefined),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('tab', { name: /^Files/ })).toHaveTextContent('5');
    await expect(canvasElement.querySelector('[aria-label="Files to attach to the card"]')).toBeVisible();
    await settled(canvasElement);
  },
};

/** An attached note, read as markdown by its name though stored as bytes, with a Remove before the card is started. */
export const FilesMarkdown: Story = {
  render: () => filesOf('notes.md'),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByText('Stored as application/octet-stream: read as text and highlighted by its extension.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** A picture, previewed from the api. */
export const FilesPicture: Story = {
  render: () => filesOf('shot-of-the-runs-page-heading.png'),
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByRole('img', { name: 'shot-of-the-runs-page-heading.png' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** A style sheet, highlighted by its extension. */
export const FilesCss: Story = {
  render: () => filesOf('page.css'),
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByRole('region', { name: 'Source of page.css' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** A file too large to read: its type and size, with Download. */
export const FilesBinary: Story = {
  render: () => filesOf('archive.zip'),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: 'Download' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** A file its factory no longer keeps: said so, with nothing to show. */
export const FilesNotKept: Story = {
  render: () => filesOf('old-log.txt'),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-not-kept]')).toHaveTextContent('Let go of: attach it again');
    await settled(canvasElement);
  },
};

/** A started card's files: said and never changed, so no drop zone and no Remove. */
export const FilesOfAStartedCard: Story = {
  render: () => filesOf('notes.md', { state: 'succeeded', phase: 'done', startedAs: ['fix-it-r1'] }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelector('[aria-label="Files to attach to the card"]')).toBeNull();
    await expect(page.queryByRole('button', { name: 'Remove' })).toBeNull();
    await settled(canvasElement);
  },
};

/** A done card at 360 pixels: the heading wraps, the aside stacks above the file, and nothing is wider than the column. */
export const Narrow: Story = {
  render: () =>
    drawn(card({ state: 'succeeded', phase: 'done', startedAs: ['fix-it-r1'], after: ['write-the-brief-q1a1'] }), {
      width: 360,
      seed: [
        [runObjectQuery('fix-it-r1').queryKey, run('fix-it-r1', 'succeeded', 5.02)],
        neighbour('write-the-brief-q1a1', 'Write the brief'),
      ],
    }),
  play: async ({ canvasElement }) => {
    const article = canvasElement.querySelector<HTMLElement>('article')!;
    await expect(article.scrollWidth).toBeLessThanOrEqual(article.clientWidth);
    await settled(canvasElement);
  },
};

/** A card at work at 1600 pixels: the file and the aside side by side. */
export const Wide: Story = {
  render: () =>
    drawn(card({ state: 'running', phase: 'working', startedAs: ['fix-it-r1'] }), {
      width: 1600,
      seed: [[runObjectQuery('fix-it-r1').queryKey, run('fix-it-r1', 'running', 2.4)]],
    }),
  play: async ({ canvasElement }) => {
    const [file, aside] = [canvasElement.querySelector('[data-file-view]')!, canvasElement.querySelector('aside')!];
    await expect(aside.getBoundingClientRect().left).toBeGreaterThan(file.getBoundingClientRect().right - 1);
    await settled(canvasElement);
  },
};
