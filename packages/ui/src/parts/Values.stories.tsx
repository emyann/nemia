import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { List, Rows, Table } from './Values.tsx';

/** What draws plain data for a field's widget and for a closeout's view: a table of objects, a list of scalars, an object's rows. */
const meta: Meta = { title: 'Run/Values' };
export default meta;

/** A table of objects: a column for each key any row has, a dash where a row lacks one, a string cell as its markdown. */
export const Objects: StoryObj<{ rows: Record<string, unknown>[] }> = {
  args: {
    rows: [
      { path: 'src/facts/closeoutView.ts', why: 'the catalog and the view, **resolved**', lines: 140 },
      { path: 'src/components/catalog/index.ts', why: 'the door' },
      { path: 'src/components/closeout/CloseoutView.tsx', why: 'the registry', lines: 190 },
    ],
  },
  render: ({ rows }) => <Table rows={rows} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-table] tbody tr').length).toBe(3);
    await expect(canvasElement.querySelectorAll('[data-dash]').length).toBe(1);
  },
};

/** A table too wide for its place: it scrolls inside its own box, and nothing around it does. */
export const ObjectsNarrow: StoryObj<{ rows: Record<string, unknown>[] }> = {
  args: Objects.args,
  render: ({ rows }) => (
    <div style={{ width: 328 }} data-box>
      <Table rows={rows} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const table = canvasElement.querySelector('[role="group"]')!;
    await expect(table.scrollWidth).toBeGreaterThan(table.clientWidth);
    const box = canvasElement.querySelector('[data-box]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};

/** A list of scalars, a line each. */
export const Scalars: StoryObj<{ items: unknown[] }> = {
  args: { items: ['Nothing reads a name.', 'One component system, `ui/ds`.', 360] },
  render: ({ items }) => <List items={items} />,
};

const LONG_ITEM =
  'The first night removes months of records at once and holds the disk while it does, so it is cut into batches of a hundred runs, each a pass of its own, and a run started that night still gets its turn, whatever the batch it falls in.';

/** One list in a view with little room and in one with enough: the long item is cut in the first alone, which says how to read it all. */
export const LongItem: StoryObj<{ items: unknown[] }> = {
  args: { items: ['A short one.', LONG_ITEM] },
  render: ({ items }) => (
    <div className="space-y-6">
      {[360, 900].map((width) => (
        <div key={width} data-width={width} className="@container/view" style={{ width, maxWidth: '100%' }}>
          <List items={items} all={{ face: 'All of it', name: 'All of it, Risks', open: () => undefined }} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const ways = [...canvasElement.querySelectorAll('[data-read-all]')];
    await expect(ways.map((way) => way.closest('[data-width]')?.getAttribute('data-width'))).toEqual(['360']);
  },
};

/** An object's rows: each key and its value. */
export const Keys: StoryObj<{ value: Record<string, unknown> }> = {
  args: { value: { rounds: 3, cost: '$80', files: ['a.ts', 'b.ts'] } },
  render: ({ value }) => (
    <div>
      <Rows value={value} />
    </div>
  ),
};
