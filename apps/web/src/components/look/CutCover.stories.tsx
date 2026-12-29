import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, within } from 'storybook/test';
import { Body } from 'ui/ds';
import { atRest } from 'ui/stories/play';
import { ON_PLAIN } from 'ui/stories/grounds';
import { CutCover } from './CutCover';
import { CutFrame } from './CutFrame';

/** A cut frame that is one button whole: the press over it, in the frame's cut. */
const meta: Meta<typeof CutCover> = { title: 'Look/CutCover', component: CutCover };
export default meta;

/** A frame under its press, which holds itself in once pressed and says whether the keyboard is on it. */
function Covered({ onPress }: { onPress: () => void }) {
  const [[pressed, reached], setSo] = useState([false, false]);
  return (
    <div style={ON_PLAIN}>
      <div className="relative w-72" data-reached={reached}>
        <CutFrame size={12}>
          <Body size="medium" component="span" className="block p-4">
            The whole frame is pressed
          </Body>
        </CutFrame>
        <CutCover
          cut={12}
          label="The frame"
          pressed={pressed}
          onPress={() => {
            setSo(([was, on]) => [!was, on]);
            onPress();
          }}
          onReached={(on) => setSo(([was]) => [was, on])}
        />
      </div>
    </div>
  );
}

/** Pressed by the pointer and let go by the keyboard: one press each, and the frame is told only of the keyboard. */
export const Pressed: StoryObj<typeof CutCover> = {
  args: { onPress: fn() },
  render: ({ onPress }) => <Covered onPress={onPress} />,
  play: async ({ canvasElement, userEvent, args }) => {
    const button = within(canvasElement).getByRole('button', { name: 'The frame' });
    const box = canvasElement.querySelector('[data-reached]');
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await expect(box).toHaveAttribute('data-reached', 'true');
    await userEvent.keyboard('{Enter}');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(args.onPress).toHaveBeenCalledTimes(2);
    await userEvent.tab();
    await expect(box).toHaveAttribute('data-reached', 'false');
    atRest();
  },
};
