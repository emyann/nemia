import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { atRest, tabTo } from 'ui/stories/play';
import { FileTrigger, TextField } from 'ui/ds';
import { PendingButton } from './PendingButton';
import { ON_CARD } from 'ui/stories/grounds';
import { ROW } from './stories.fixture';

/** The kit's button whose press may be still out: it draws the look's wait as its icon and takes no second press. */
const meta: Meta<typeof PendingButton> = { title: 'Look/PendingButton', component: PendingButton, args: { pending: true } };
export default meta;

type Story = StoryObj<typeof PendingButton>;

/** Still out in each of the kit's variants: none is drawn disabled, and none draws the kit's own spinner. */
export const Variants: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'flex' }}>
      <PendingButton {...args}>Saving…</PendingButton>
      <PendingButton {...args} variant="outlined">
        Asking…
      </PendingButton>
      <PendingButton {...args} variant="tonal">
        Starting…
      </PendingButton>
      <PendingButton {...args} variant="tonal" color="error" size="xsmall">
        Removing…
      </PendingButton>
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const name of ['Saving…', 'Asking…', 'Starting…', 'Removing…']) {
      const button = within(canvasElement).getByRole('button', { name });
      await expect(button).toBeEnabled();
      await expect(button.querySelector('[data-pending]'), `${name} draws the look's wait`).not.toBeNull();
    }
    await expect(canvasElement.querySelector('[data-slot="button-spinner"]')).toBeNull();
  },
};

/** A button whose first press starts a wait that never ends, counted on its ground (`data-presses`). */
function StaysOut() {
  const [presses, setPresses] = useState(0);
  return (
    <div data-presses={presses} style={ON_CARD}>
      <PendingButton
        variant="outlined"
        data-press-story
        pending={presses > 0}
        isDisabled={presses > 0}
        onPress={() => setPresses((n) => n + 1)}
      >
        Preview
      </PendingButton>
    </div>
  );
}

/** How many times the press drawn in `canvas` was heard. */
const pressesIn = (canvas: HTMLElement) => canvas.querySelector('[data-presses]')?.getAttribute('data-presses');

/** Pressed, it takes no second press by a click, Enter or Space, and keeps the focus. */
export const RefusesASecondPress: Story = {
  render: () => <StaysOut />,
  play: async ({ canvasElement, userEvent }) => {
    await tabTo(userEvent, 'pressStory');
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    const button = within(canvasElement).getByRole('button', { name: 'Preview' });
    await userEvent.click(button);
    await expect(pressesIn(canvasElement)).toBe('1');
    await expect(button).toHaveFocus();
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    atRest();
  },
};

/** A form of one field whose submit starts a wait that never ends, counted on its ground (`data-presses`). */
function OneField() {
  const [sent, setSent] = useState(0);
  return (
    <form
      data-presses={sent}
      style={{ ...ON_CARD, display: 'flex', gap: 12, alignItems: 'center' }}
      onSubmit={(event) => {
        event.preventDefault();
        setSent((n) => n + 1);
      }}
    >
      <TextField label="Name" defaultValue="my-app" />
      <PendingButton type="submit" pending={sent > 0}>
        Save
      </PendingButton>
    </form>
  );
}

/** As the submit of a form of one field: Enter in the field sends nothing more while the first is out. */
export const RefusesEnterInAField: Story = {
  render: () => <OneField />,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: 'Name' }), '{Enter}');
    await userEvent.keyboard('{Enter}');
    await expect(pressesIn(canvasElement)).toBe('1');
    atRest();
  },
};

/** What a press hands it by context is refused too: around it a file trigger opens no picker while the last pick is out. */
export const OpensNoFilePicker: Story = {
  render: (args) => (
    <div style={ON_CARD}>
      <FileTrigger onSelect={() => {}}>
        <PendingButton {...args} variant="tonal" data-press-story>
          Choose files
        </PendingButton>
      </FileTrigger>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    let opened = 0;
    canvasElement.querySelector('input[type="file"]')!.addEventListener('click', (event) => {
      event.preventDefault();
      opened += 1;
    });
    await tabTo(userEvent, 'pressStory');
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Choose files' }));
    await expect(opened).toBe(0);
    atRest();
  },
};

/** In a narrow column, beside a second button: the row wraps, and nothing is cut. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'flex', width: 200 }}>
      <PendingButton {...args}>Saving…</PendingButton>
      <PendingButton pending={false} variant="outlined">
        Cancel
      </PendingButton>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[style*="width"]')!;
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};
