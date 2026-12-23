import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { Body, Button, Title } from '@/components/ui/ds';
import { CutFrame } from './CutFrame';
import { PageFade } from './Moving';
import { Travelled, travelFrom } from './Travelled';

/** The page of a card, whose start opens its run's page; and that page, opened with no card behind it, or by another card's run. */
function Started({ width }: { width: number }) {
  const [run, setRun] = useState<string | null>(null);
  const open = (id: string, left?: string) => {
    if (left !== undefined) travelFrom('a-card', left);
    setRun(id);
  };
  return (
    <div style={{ width }} className="max-w-full">
      <PageFade key={run ?? 'card'} className="flex flex-col gap-6">
        {run === null ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Button variant="outlined" size="xsmall" onPress={() => open('a-run')}>
                Open the run
              </Button>
              <Button variant="outlined" size="xsmall" onPress={() => open('a-run', 'another-run')}>
                Start another
              </Button>
            </div>
            <div className="ml-auto w-72 max-w-full">
              <CutFrame size={24}>
                <article data-travels="a-card" className="flex flex-col items-start gap-3 p-4">
                  <Body size="medium" component="p" className="font-medium">
                    A card that starts
                  </Body>
                  <Button variant="outlined" size="xsmall" onPress={() => open('a-run', 'a-run')}>
                    Start
                  </Button>
                </article>
              </CutFrame>
            </div>
          </>
        ) : (
          <>
            <Travelled as="header" run={run} className="space-y-3">
              <Title size="large" component="h1">
                A card that starts
              </Title>
              <Body size="medium">Its run, just started.</Body>
            </Travelled>
            <Body size="medium" data-page-rest>
              The rest of the run's page.
            </Body>
          </>
        )}
      </PageFade>
    </div>
  );
}

/**
 * A card that becomes its run's head: its box is kept as a start leaves, and the head of the run's page grows from it and settles in its
 * own place, once. Pictured under reduced motion, each end stands still; `test/e2e/motion.test.ts` reads the move.
 */
const meta: Meta<typeof Started> = { title: 'Look/Travelled', component: Started, args: { width: 880 } };
export default meta;

type Story = StoryObj<typeof Started>;

/** The card before its start. */
export const Card: Story = {};

/** The start pressed: the head the card became, at rest over its page. */
export const Head: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Start' }));
    await expect(within(canvasElement).getByRole('heading', { name: 'A card that starts' })).toBeInTheDocument();
    atRest();
  },
};

/** The card before its start, on a narrow page. */
export const CardNarrow: Story = { args: { width: 328 } };

/** The head it became, on a narrow page. */
export const HeadNarrow: Story = { ...Head, args: { width: 328 } };
