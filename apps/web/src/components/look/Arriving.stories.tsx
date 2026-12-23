import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { Body, Button, Label } from '@/components/ui/ds';
import { CutFrame } from './CutFrame';
import { MeaningTag } from './MeaningTag';
import { Moving, MovingGroup, useEmptied } from './Moving';
import { useArrivals } from './arrivals';

/** The steps that wait, `count` of them at the first read, as rows of a frame, `width` pixels wide, and the press that brings one more. */
function Rows({ count, width }: { count: number; width: number }) {
  const [names, setNames] = useState(() => Array.from({ length: count }, (_, at) => `Step ${at + 1}`));
  const arrives = useArrivals(names);
  const emptied = useEmptied(names.length);
  return (
    <div style={{ width }} className="flex max-w-full flex-col items-start gap-4">
      <Button variant="outlined" size="xsmall" onPress={() => setNames([...names, `Step ${names.length + 1}`])}>
        One more waits
      </Button>
      {emptied.drawn ? (
        <Body size="medium">Nothing waits on you.</Body>
      ) : (
        <CutFrame hue="yours" className="w-full">
          <ul className="m-0 list-none p-0">
            <MovingGroup onExited={emptied.onExited}>
              {names.map((name) => (
                <Moving
                  key={name}
                  as="li"
                  moved="row"
                  data-row={name}
                  data-wait-edge
                  data-arrives={arrives(name) ? '' : undefined}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-4 py-3 last:border-b-0 last:[--wait-edge-end:27px]"
                >
                  <Body size="large" component="span">
                    {name}
                  </Body>
                  <MeaningTag hue="yours" data-wait-ring>
                    Approve
                  </MeaningTag>
                </Moving>
              ))}
            </MovingGroup>
          </ul>
        </CutFrame>
      )}
    </div>
  );
}

/** An ask that comes while its page is open: a frame in yours, its label the words that wait. */
function Ask() {
  const [asked, setAsked] = useState(false);
  const arrives = useArrivals(asked ? ['ask'] : []);
  return (
    <div className="flex w-96 max-w-full flex-col items-start gap-4">
      <Button variant="outlined" size="xsmall" onPress={() => setAsked(true)}>
        It asks
      </Button>
      {asked && (
        <section aria-label="Waits on you" data-arrives={arrives('ask') ? '' : undefined} className="w-full">
          <CutFrame hue="yours" size={24}>
            <div className="p-4">
              <Label size="large" component="h2" data-wait-ring className="w-fit">
                Waits on you
              </Label>
            </div>
          </CutFrame>
        </section>
      )}
    </div>
  );
}

/**
 * What newly waits on the person: its yellow edge drawn down and one ring from its words, once, and nothing for what waited at the first
 * read. Pictured under reduced motion, the edge is whole; `test/e2e/motion.test.ts` reads the move.
 */
const meta: Meta<typeof Rows> = { title: 'Look/Arriving', component: Rows, args: { count: 2, width: 640 } };
export default meta;

type Story = StoryObj<typeof Rows>;

/** What waited at the first read, each with its edge: none arrives. */
export const Waiting: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-wait-edge]')).toHaveLength(2);
    await expect(canvasElement.querySelector('[data-arrives]')).toBeNull();
  },
};

/** One more comes, and once it has come nothing is marked as arriving. */
export const OneMore: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'One more waits' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-wait-edge]')).toHaveLength(3));
    await waitFor(() => expect(canvasElement.querySelector('[data-arrives]')).toBeNull());
    atRest();
  },
};

/** One comes to an empty list, and arrives as any other. */
export const FirstOne: Story = {
  args: { count: 0 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toHaveTextContent('Nothing waits on you.');
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'One more waits' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-wait-edge]')).toHaveLength(1));
    await waitFor(() => expect(canvasElement.querySelector('[data-arrives]')).toBeNull());
    atRest();
  },
};

/** Nothing waits yet: the list a first one comes to. */
export const NoneYet: Story = { args: { count: 0 } };

/** The rows on a narrow page. */
export const Narrow: Story = { args: { width: 328 } };

/** An ask that came while its page was open, its frame whole. */
export const Frame: Story = {
  render: () => <Ask />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'It asks' }));
    await expect(within(canvasElement).getByRole('region', { name: 'Waits on you' })).toBeVisible();
    await waitFor(() => expect(canvasElement.querySelector('[data-arrives]')).toBeNull());
    atRest();
  },
};

/** The page before its ask comes. */
export const NoAsk: Story = { render: () => <Ask /> };
