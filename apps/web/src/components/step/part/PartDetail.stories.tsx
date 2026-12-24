import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { StepView } from '@/lib/runView';
import { stepPartOf } from '@/lib/stepPart';
import { PartDetail } from './PartDetail';
import { CODES, NOW, PLAN, runOf, stepOf, tryOf } from '../../../../.storybook/fixtures/steps';
import { Unread } from '../../../../.storybook/unread';

type Denied = NonNullable<StepView['denied']>;

/** The detail of a step that is done, its harness having refused its try what `denied` says, in a column `width` px wide. */
function Refused({ denied, width = 720 }: { denied: Denied; width?: number }) {
  const run = runOf({ ...stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]), denied });
  const { detail } = stepPartOf(run, 'design', NOW);
  return (
    <Unread>
      <div data-column style={{ width, maxWidth: '100%' }}>
        {detail !== 'none' && <PartDetail run={run} step={run.steps[0]} detail={detail} />}
      </div>
    </Unread>
  );
}

/** The step's facts, its detail opened as a person opens it: the words of the row `label`, null where there is no such row. */
async function factsOf(canvasElement: HTMLElement) {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Detail' }));
  return (label: string) => canvasElement.querySelector(`[data-fact="${label}"] dd`)?.textContent ?? null;
}

/**
 * A step's detail, by what its harness refused it: the calls a rule or a check denied, and those nobody judged, a row each.
 */
const meta = { title: 'Run/PartDetail', component: Refused } satisfies Meta<typeof Refused>;
export default meta;
type Story = StoryObj<typeof meta>;

const JUDGED = ['Bash(npm run build -- --mode production)', 'WebFetch'];
const UNJUDGED: Denied['unchecked'] = [
  { call: 'Bash(npm test -- packages/checkout/test/totals.test.ts)', reason: 'NoVerdict' },
  { call: 'Edit(src/flag.ts)', reason: 'NobodyToAsk' },
];

/** Every refused call was judged: one row, with no word of a check. */
export const Denied: Story = {
  args: { denied: { words: '', calls: JUDGED, unchecked: [] } },
  play: async ({ canvasElement }) => {
    const fact = await factsOf(canvasElement);
    await expect(fact('denied')).toBe(JUDGED.join(', '));
    await expect(fact('not checked')).toBeNull();
  },
};

/** Nobody judged any refused call: no row says denied, and each call says why. */
export const NotChecked: Story = {
  args: { denied: { words: '', calls: [], unchecked: UNJUDGED } },
  play: async ({ canvasElement }) => {
    const fact = await factsOf(canvasElement);
    await expect(fact('denied')).toBeNull();
    await expect(fact('not checked')).toContain('Edit(src/flag.ts) · nobody to ask');
  },
};

/** Some of each: two rows, the judged calls first. */
export const Both: Story = {
  args: { denied: { words: '', calls: JUDGED, unchecked: UNJUDGED } },
  play: async ({ canvasElement }) => {
    const fact = await factsOf(canvasElement);
    await expect(fact('denied')).toBe(JUDGED.join(', '));
    await expect(fact('not checked')).toContain('the check gave no answer');
  },
};

/** Both in a narrow column: the calls wrap, and nothing scrolls sideways. */
export const BothNarrow: Story = {
  args: { ...Both.args, width: 360 },
  play: async (context) => {
    await Both.play?.(context);
    const column = context.canvasElement.querySelector('[data-column]')!;
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};
