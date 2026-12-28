import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { Body, Button } from 'ui/ds';
import type { PageWay } from '@/lib/motion';
import { Choice, ChoiceGroup } from './ChoiceGroup';
import { PageFade, SlideAlong } from './MotionRoot';

/** A page and a strip's view that come in under a frame that stays, beside what moves in a list, which the package's stories show. */
const meta: Meta = { title: 'Look/Moving' };
export default meta;

/** A page's content, which comes in as the page changes, rising or along its tabs, under a head that stays. */
export const Page: StoryObj<{ page: number }> = {
  args: { page: 1 },
  render: ({ page }) => {
    const [{ at, way }, setAt] = useState<{ at: number; way: PageWay }>({ at: page, way: 'rise' });
    const go = (to: number, by: PageWay) => () => setAt({ at: to, way: by });
    return (
      <div className="flex flex-col gap-4">
        <div data-page-head className="flex items-center gap-4">
          <Body size="large" component="span">
            The head
          </Body>
          <Button variant="outlined" size="xsmall" onPress={go(at + 1, 'rise')}>
            Next page
          </Button>
          <Button variant="outlined" size="xsmall" onPress={go(at + 1, 'forward')}>
            Tab after
          </Button>
          <Button variant="outlined" size="xsmall" onPress={go(at - 1, 'back')}>
            Tab before
          </Button>
        </div>
        <PageFade key={at} way={way} className="flex flex-col gap-2">
          <Body size="medium" className="m-0" data-page-name>
            Page {at}
          </Body>
        </PageFade>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvasElement.querySelector('[data-page-name]')).toHaveTextContent('Page 1');
    await userEvent.click(canvas.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-page-name]')).toHaveTextContent('Page 2'));
    atRest();
  },
};

/** The views the strip of `Along` opens, in its order. */
const VIEWS = ['spec', 'changes', 'checks'];

/** The view a choice of a strip opens, which comes in along the strip as another is made. */
export const Along: StoryObj<{ view: string }> = {
  args: { view: 'spec' },
  render: ({ view }) => {
    const [at, setAt] = useState(view);
    return (
      <div className="flex flex-col gap-4">
        <ChoiceGroup aria-label="What is shown" value={at} onChange={setAt} className="gap-2">
          {VIEWS.map((name) => (
            <Choice key={name} id={name}>
              {name}
            </Choice>
          ))}
        </ChoiceGroup>
        <SlideAlong at={at} strip={VIEWS}>
          <Body size="medium" className="m-0" data-view-name>
            The view of {at}
          </Body>
        </SlideAlong>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('radio', { name: 'changes' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-view-name]')).toHaveTextContent('The view of changes'));
    await expect(canvasElement.querySelectorAll('[data-view-name]'), 'the one before goes at once').toHaveLength(1);
    atRest();
  },
};
