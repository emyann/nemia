import { useState, type CSSProperties } from 'react';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { Button, FileTrigger, IconButton, Label, Menu, TextField } from '../ds/index.ts';
import { Pending } from './Pending.tsx';
import { ON_CARD } from '../../stories/grounds.ts';
import { atRest, tabTo } from '../../stories/play.ts';

/** Buttons side by side, which wrap where they do not fit. */
const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 };

/**
 * A wait still out: the kit's small circular ProgressIndicator, drawn in the ink of what holds it, and the icon of the
 * kit's button while its press is out (`isLoading`), when it takes no second one.
 */
const meta: Meta<typeof Pending> = {
  title: 'Look/Pending',
  component: Pending,
  args: { size: 20 },
  render: (args) => (
    <div style={{ ...ON_CARD, display: 'flex', gap: 16, alignItems: 'center' }}>
      <Pending {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const ring = canvasElement.querySelector('[data-pending]');
    await expect(ring).not.toBeNull();
    await expect(ring).toHaveAttribute('aria-hidden', 'true');
  },
};
export default meta;

type Story = StoryObj<typeof Pending>;

/** Alone, at a small button's icon size. */
export const Alone: Story = {};

/** In a tag's line of text, as a fix or an upgrade at work draws it beside its word. */
export const InAWord: Story = {
  args: { size: 14 },
  render: (args) => (
    <div style={ON_CARD}>
      <Label component="span" size="medium" className="inline-flex items-center gap-1 bg-surface-container-highest px-2 py-0.5">
        <Pending {...args} />
        Running
      </Label>
    </div>
  ),
};

/**
 * In each button whose press is still out, beside one at rest: filled, outlined, tonal and the error's, and icon buttons. The ring stands
 * in the icon's place, none is drawn disabled, and each keeps its name.
 */
export const InButtons: Story = {
  render: () => (
    <div style={{ ...ON_CARD, ...ROW }}>
      <Button isLoading icon={Trash2}>
        Saving…
      </Button>
      <Button isLoading variant="outlined">
        Asking…
      </Button>
      <Button isLoading variant="tonal">
        Starting…
      </Button>
      <Button isLoading variant="tonal" color="error" size="xsmall">
        Removing…
      </Button>
      <IconButton isLoading icon={Trash2} variant="standard" size="xsmall" aria-label="Standard" />
      <IconButton isLoading icon={Trash2} variant="outlined" size="small" aria-label="Outlined" />
      <IconButton isLoading icon={Trash2} variant="tonal" size="small" aria-label="Tonal" />
      <Button icon={Trash2} variant="outlined">
        At rest
      </Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of ['Saving…', 'Asking…', 'Starting…', 'Removing…', 'Standard', 'Outlined', 'Tonal']) {
      const button = canvas.getByRole('button', { name });
      await expect(button).toBeEnabled();
      await expect(button.querySelector('[data-pending]'), `${name} draws the look's wait`).not.toBeNull();
    }
    await expect(canvas.getByRole('button', { name: 'At rest' }).querySelector('[data-pending]')).toBeNull();
    await expect(canvas.queryByRole('progressbar')).toBeNull();
  },
};

/** A button whose first press starts a wait that never ends and turns its group off, counted on its ground (`data-presses`). */
function StaysOut() {
  const [presses, setPresses] = useState(0);
  return (
    <div data-presses={presses} style={ON_CARD}>
      <Button variant="outlined" data-press-story isLoading={presses > 0} isDisabled={presses > 0} onPress={() => setPresses((n) => n + 1)}>
        Preview
      </Button>
    </div>
  );
}

/** How many times the press drawn in `canvas` was heard. */
const pressesIn = (canvas: HTMLElement) => canvas.querySelector('[data-presses]')?.getAttribute('data-presses');

/** Pressed, it takes no second press by Enter, Space or a click, keeps the focus though its group is off, and is said to be working. */
export const RefusesASecondPress: Story = {
  render: () => <StaysOut />,
  play: async ({ canvasElement, userEvent }) => {
    await tabTo(userEvent, 'pressStory');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(document.querySelector('[data-slot="announcer"]')).toHaveTextContent('Working…'));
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
      <Button type="submit" isLoading={sent > 0}>
        Save
      </Button>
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

/** What a trigger hands a button by context is refused too: a file trigger opens no picker while the last pick is out. */
export const OpensNoFilePicker: Story = {
  render: () => (
    <div style={ON_CARD}>
      <FileTrigger onSelect={() => {}}>
        <Button isLoading variant="tonal" data-press-story>
          Choose files
        </Button>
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

/** As a menu's trigger, while what the menu asked for is out: no click and no key opens the menu, and it keeps the focus. */
export const OpensNoMenu: Story = {
  render: () => (
    <div style={ON_CARD}>
      <Menu
        items={[{ id: 'remove', label: 'Remove' }]}
        triggerButton={<IconButton isLoading data-press-story icon={MoreHorizontal} variant="standard" size="small" aria-label="More" />}
      />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const button = within(canvasElement).getByRole('button', { name: 'More' });
    await tabTo(userEvent, 'pressStory');
    for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
      await userEvent.keyboard(key);
      await expect(within(document.body).queryByRole('menu'), `${key} opens nothing`).toBeNull();
    }
    await userEvent.click(button);
    await expect(within(document.body).queryByRole('menu')).toBeNull();
    await expect(button).toHaveFocus();
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    atRest();
  },
};

/** In a narrow column, beside a second button: the row wraps, and nothing is cut. */
export const Narrow: Story = {
  render: () => (
    <div style={{ ...ON_CARD, ...ROW, width: 200 }}>
      <Button isLoading>Saving…</Button>
      <Button variant="outlined">Cancel</Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[style*="width"]')!;
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};
