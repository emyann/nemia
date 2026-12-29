/**
 * The views the pages of the site draw: one for each part of the catalog, by the part's name, and two whole ones, `closeout` and `gate`.
 * Those of the builtin skill's worked step are read from its file (`worked.ts`). A page names one (`<Drawn view="Questions" />`,
 * `Drawn.astro`) and writes none of its own. Each is what an author writes, the schema of the step's output and the view, with an output
 * to draw and, for a part Nemia reads from elsewhere, what it reads there. A new part of the catalog is refused here until it has one
 * (`test/examples.test.ts`); a view Nemia would refuse is refused by `tools/guards/test/docs-views.test.ts`, which loads each as a step.
 * It imports types alone, so that guard reads it.
 */
import type { ViewPlain } from 'ui/facts/viewContext';
import type { ViewPart } from 'ui/facts/viewParts';
import type { OutputSchema, WrittenView } from 'ui/facts/writtenView';

/** One view, and what it is drawn from. */
export type Example = {
  /**
   * Whether it is only read, moves on a press (an item picked, an id copied), is drawn read and then answered, or is a whole gate, drawn
   * once as the person who answers it sees it. What is only read sends no script.
   */
  readonly draws: 'reads' | 'moves' | 'answers' | 'gate';
  /** Whether it is a view for the gate, which alone may place some parts; a closeout's view where it is left out. */
  readonly gate?: true;
  readonly schema: OutputSchema;
  /** The step that signs it off, where a part says its name. */
  readonly step?: string;
  /** The view its author wrote; null for the one Nemia makes. */
  readonly view: WrittenView | null;
  readonly output: Readonly<Record<string, unknown>>;
  /** What Nemia makes of the closeout beside its output: the questions, the budgets, the changes, the asks and the files. */
  readonly made?: Omit<ViewPlain['data'], 'run' | 'step' | 'output'>;
};

/** The schema of an output that gives every one of `properties`. */
const giving = (properties: OutputSchema['properties']) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const TEXT = { type: 'string' };
const TEXTS = { type: 'array', items: TEXT };

/** A list of objects that hold `properties`. */
const listOf = (properties: OutputSchema['properties']) => ({ type: 'array', items: giving(properties) });

/** A view of the nodes `children`, one under another, those with a node of their own in `elements`. */
const stacked = (children: string[], elements: Record<string, { type: string; props: object; children: string[] }> = {}) => ({
  root: 'root',
  elements: { root: { type: 'Stack', props: {}, children }, ...elements },
});

/** The part `type` drawing the field `name`, bound to its prop `prop`. */
const drawing = (name: string, type: string, prop: string, beside: object = {}) =>
  stacked([`field:${name}`], {
    [`field:${name}`]: { type, props: { [prop]: { $state: `/output/${name}` }, ...beside }, children: [] },
  });

const REPORT = 'The guide is **ready to publish**. Two pages still use the old name of the setting.';
const PAGES = [
  { page: 'Install', words: 420, state: 'done' },
  { page: 'Upgrade', words: 610, state: 'to check' },
];
const QUESTION = {
  title: 'Who is the guide for?',
  body: 'It changes how much of the setup it explains.',
  options: [
    { label: 'New users', meaning: 'It starts from an empty machine.' },
    { label: 'Admins', meaning: 'It starts from a running server.' },
  ],
  recommended: 'New users',
  multiple: false,
};
const SHOT = { size: 1_024, kind: 'image' as const };

export const EXAMPLES = {
  closeout: {
    draws: 'reads',
    schema: giving({ report: TEXT, findings: TEXTS }),
    view: stacked(['field:report', 'to-fix'], {
      'field:report': { type: 'Prose', props: { text: { $state: '/output/report' } }, children: [] },
      'to-fix': { type: 'Group', props: { title: 'To fix' }, children: ['field:findings'] },
    }),
    output: { report: REPORT, findings: ['Install: says the old name twice', 'Upgrade: links to a page that is gone'] },
  },
  gate: {
    draws: 'gate',
    gate: true,
    schema: giving({ report: TEXT, files: TEXTS, risks: TEXTS, questions: { 'x-shape': 'questions' } }),
    view: stacked(['field:report', 'files', 'risks'], {
      files: { type: 'Count', props: { items: { $state: '/output/files' }, one: 'file', many: 'files' }, children: [] },
      risks: { type: 'First', props: { title: 'Risks', items: { $state: '/output/risks' }, most: 3 }, children: [] },
    }),
    output: {
      report: REPORT,
      files: ['install.md', 'upgrade.md', 'settings.md'],
      risks: ['The old name is still searched for', 'Two pictures are out of date'],
      questions: [QUESTION],
    },
    made: { questions: { questions: [QUESTION] } },
  },
  Stack: {
    draws: 'reads',
    schema: giving({ report: TEXT, verdict: { type: 'string', enum: ['ready', 'not yet'] } }),
    view: stacked(['field:verdict', 'field:report']),
    output: { report: REPORT, verdict: 'ready' },
  },
  Group: {
    draws: 'reads',
    schema: giving({ links: TEXTS }),
    view: stacked(['broken'], { broken: { type: 'Group', props: { title: 'Broken links' }, children: ['field:links'] } }),
    output: { links: ['/guide/old-name', '/guide/first-steps'] },
  },
  Prose: {
    draws: 'reads',
    schema: giving({ report: TEXT }),
    view: drawing('report', 'Prose', 'text'),
    output: { report: `${REPORT}\n\n- Install\n- Upgrade` },
  },
  Tag: {
    draws: 'reads',
    schema: giving({ verdict: TEXT }),
    view: drawing('verdict', 'Tag', 'word'),
    output: { verdict: 'ready' },
  },
  Figure: {
    draws: 'reads',
    schema: giving({ pages: { type: 'integer' } }),
    view: drawing('pages', 'Figure', 'value'),
    output: { pages: 12 },
  },
  YesNo: {
    draws: 'reads',
    schema: giving({ safe: { type: 'boolean' } }),
    view: drawing('safe', 'YesNo', 'value', { note: 'No page needs a new screenshot.' }),
    output: { safe: true },
  },
  List: {
    draws: 'reads',
    schema: giving({ sources: TEXTS }),
    view: drawing('sources', 'List', 'items'),
    output: { sources: ['The settings page', 'The changelog', 'Three support threads'] },
  },
  Count: {
    draws: 'reads',
    schema: giving({ links: TEXTS }),
    view: stacked(['broken', 'field:links'], {
      broken: { type: 'Count', props: { items: { $state: '/output/links' }, one: 'broken link', many: 'broken links' }, children: [] },
    }),
    output: { links: ['/guide/old-name', '/guide/first-steps'] },
  },
  First: {
    draws: 'reads',
    schema: giving({ risks: TEXTS }),
    view: stacked(['top', 'field:risks'], {
      top: { type: 'First', props: { title: 'Top risks', items: { $state: '/output/risks' }, most: 2 }, children: [] },
    }),
    output: { risks: ['The old name is still searched for', 'Two pictures are out of date', 'The upgrade page is long'] },
  },
  Items: {
    draws: 'moves',
    schema: giving({ pages: listOf({ page: TEXT, words: { type: 'integer' }, state: TEXT }) }),
    view: drawing('pages', 'Items', 'items', { name: ['page'], tag: 'state' }),
    output: { pages: PAGES },
  },
  Table: {
    draws: 'reads',
    schema: giving({ pages: listOf({ page: TEXT, words: { type: 'integer' }, state: TEXT }) }),
    view: drawing('pages', 'Table', 'rows'),
    output: { pages: PAGES },
  },
  Rows: {
    draws: 'reads',
    schema: giving({ totals: giving({ pages: { type: 'integer' }, words: { type: 'integer' } }) }),
    view: drawing('totals', 'Rows', 'value'),
    output: { totals: { pages: 12, words: 5400 } },
  },
  Link: {
    draws: 'reads',
    schema: giving({ draft: { 'x-shape': 'link' } }),
    view: drawing('draft', 'Link', 'href'),
    output: { draft: 'https://example.com/guide/draft' },
  },
  CopyId: {
    draws: 'moves',
    schema: giving({ head: { 'x-shape': 'commit' } }),
    view: drawing('head', 'CopyId', 'id'),
    output: { head: '2a8463a30c1f' },
  },
  Parts: {
    draws: 'reads',
    schema: giving({ parts: { 'x-shape': 'parts' } }),
    view: stacked(['field:parts']),
    output: {
      parts: [
        { name: 'rename', title: 'Use the new name everywhere', brief: 'Replace the old name on each page.', after: [] },
        { name: 'pictures', title: 'Take the pictures again', brief: 'Show the renamed setting.', after: ['rename'] },
      ],
    },
  },
  Changes: {
    draws: 'answers',
    schema: giving({ cards: { 'x-shape': 'changes' } }),
    view: stacked(['field:cards']),
    output: {
      cards: [
        {
          kind: 'Card',
          action: 'create',
          name: 'fix-links',
          resourceVersion: null,
          body: 'Fix the two broken links',
          labels: [],
          files: [],
        },
        {
          kind: 'Card',
          action: 'create',
          name: 'new-pictures',
          resourceVersion: null,
          body: 'Take the pictures again',
          labels: [],
          files: [],
        },
      ],
    },
    made: {
      changes: [['fix-links', 'Fix the two broken links'] as const, ['new-pictures', 'Take the pictures again'] as const].map(
        ([name, title]) => ({
          node: 'follow-up',
          kind: 'Card' as const,
          action: 'create' as const,
          name,
          title,
          declined: false,
          accepted: false,
          widenedBy: [],
          message: null,
          objects: [],
        }),
      ),
    },
  },
  Questions: {
    draws: 'answers',
    schema: giving({ open: { 'x-shape': 'questions' } }),
    view: stacked(['field:open']),
    output: { open: [QUESTION] },
    made: { questions: { open: [QUESTION] } },
  },
  Budgets: {
    draws: 'answers',
    schema: giving({ budgets: { 'x-shape': 'budgets' } }),
    view: stacked(['field:budgets']),
    output: {
      budgets: [
        { step: 'write', usd: 12, why: 'Twelve pages, a dollar each.' },
        { step: 'publish', usd: 2, why: 'It cost less than this each time.' },
      ],
    },
    made: {
      budgets: {
        from: 'proposed',
        steps: [
          {
            step: 'write',
            usd: 12,
            said: '$12.00',
            why: 'Twelve pages, a dollar each.',
            workflow: 10,
            above: true,
            measured: { runs: 9, median: 7.4, p90: 11 },
            spent: 0,
          },
          {
            step: 'publish',
            usd: 2,
            said: '$2.00',
            why: 'It cost less than this each time.',
            workflow: 4,
            above: false,
            measured: { runs: 9, median: 0.8, p90: 1.5 },
            spent: 0,
          },
        ],
        said: 'spent $1.20 so far; at most $15.20 under these caps',
        spent: { usd: 1.2, said: '$1.20' },
        rest: { usd: 0, uncapped: [] },
      },
    },
  },
  Asks: {
    draws: 'answers',
    schema: giving({ asks: { 'x-shape': 'asks' } }),
    view: stacked(['field:asks']),
    output: {
      asks: [
        { kind: 'wait', name: 'pictures', on: { kind: 'Run', name: 'pictures-7c2f' }, why: 'The guide shows its pictures.' },
        { kind: 'do', name: 'domain', what: 'Point the domain at the new site', why: 'Only its owner can.' },
      ],
    },
    made: {
      asks: [
        {
          name: 'pictures',
          field: 'asks',
          kind: 'wait',
          words: 'pictures-7c2f succeeds',
          why: 'The guide shows its pictures.',
          state: 'open',
          metAt: null,
          metBy: null,
          on: {
            kind: 'Run',
            name: 'pictures-7c2f',
            run: 'pictures-7c2f',
            title: 'Take the pictures again',
            status: 'running',
            step: 'shoot',
            costUsd: 0.6,
            needsYou: false,
            never: false,
            message: 'it has not succeeded yet',
          },
          before: ['publish'],
          holds: false,
          command: 'nemia release pictures-7c2f',
        },
        {
          name: 'domain',
          field: 'asks',
          kind: 'do',
          words: 'Point the domain at the new site',
          why: 'Only its owner can.',
          state: 'open',
          metAt: null,
          metBy: null,
          on: null,
          before: [],
          holds: false,
          command: null,
        },
      ],
    },
  },
  Files: {
    draws: 'moves',
    schema: giving({ report: TEXT }),
    view: stacked(['shots', 'field:report'], { shots: { type: 'Files', props: { title: 'Pictures' }, children: [] } }),
    output: { report: 'The setting has its new name on the page.' },
    made: {
      files: [
        {
          ...SHOT,
          path: 'settings-before.svg',
          relativePath: 'settings-before.svg',
          name: 'settings-before.svg',
          url: '/parts/before.svg',
          beforeOf: 'settings-after.svg',
        },
        {
          ...SHOT,
          path: 'settings-after.svg',
          relativePath: 'settings-after.svg',
          name: 'settings-after.svg',
          url: '/parts/after.svg',
          says: 'The new name, in the same place.',
          before: { path: 'settings-before.svg', from: 'closeout', url: '/parts/before.svg' },
        },
      ],
    },
  },
  ChangedFiles: {
    draws: 'answers',
    gate: true,
    schema: giving({ report: TEXT }),
    view: stacked(['changed', 'field:report'], { changed: { type: 'ChangedFiles', props: {}, children: [] } }),
    output: { report: 'The setting has its new name on the page.' },
    made: {
      owed: {
        base: '2a8463a',
        head: '30c1f77',
        message: null,
        items: [
          {
            path: 'pictures/settings.svg',
            change: 'modified',
            content: '30c1f77',
            kind: 'image',
            before: '/parts/before.svg',
            after: '/parts/after.svg',
            accepted: false,
          },
        ],
      },
    },
  },
  Json: {
    draws: 'reads',
    schema: giving({ raw: giving({ took: { type: 'number' }, tried: TEXTS }) }),
    view: drawing('raw', 'Json', 'value'),
    output: { raw: { took: 4.2, tried: ['search', 'index'] } },
  },
} satisfies Record<ViewPart | 'closeout' | 'gate', Example> as Record<ViewPart | 'closeout' | 'gate', Example>;

/**
 * The example `name`, for the page that draws it. Throws where there is none, naming the page, the name and the file to add it to.
 * @param name The example's name: a part of the catalog, or a whole view.
 * @param page The page that names it, as its reader finds it.
 * @param worked The views of the worked step (`workedOf`), by name.
 */
export const exampleFor = (name: string, page: string, worked: Readonly<Record<string, Example>>) => {
  const held: Readonly<Record<string, Example>> = { ...EXAMPLES, ...worked };
  const example = Object.hasOwn(held, name) ? held[name] : undefined;
  if (example === undefined)
    throw new Error(
      `${page} draws the view "${name}", which has no example: add one to EXAMPLES in apps/docs/src/views/examples.ts, or name one it has: ${Object.keys(held).join(', ')}`,
      { cause: { name, page } },
    );
  return example;
};

/** The step an example is a closeout of, where it names none. */
const STEP = 'outline';

/**
 * What an example is drawn from, as plain data: its closeout waits for an answer, and holds what Nemia makes of it.
 * @param example The example.
 */
export const plainOf = (example: Example) =>
  ({ state: 'open', data: { ...example.made, run: 'guide-1', step: example.step ?? STEP, output: example.output } }) satisfies ViewPlain;
