import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { onlyWaits } from '../../../.storybook/waits';
import { LabelTags, Labels } from './Labels';

/** A run's labels: as a row's tags, and edited on its page, the store's `factory` and `workflow` shown and never removed. */
const meta: Meta = { title: 'Run/Labels' };
export default meta;

const BOX = { maxWidth: 640, padding: 24 };
const MAP = { factory: 'acme', workflow: 'build', team: 'core', size: 'wide' };

export const Tags: StoryObj = {
  render: () => (
    <div style={BOX}>
      <LabelTags labels={MAP} />
    </div>
  ),
};

export const Edited: StoryObj = {
  render: () => (
    <div style={BOX}>
      <Labels labels={MAP} edit={() => Promise.resolve()} />
    </div>
  ),
};

/** An Add still out: it waits and is sent once however often it is pressed, and no label can be removed. */
export const Adding: StoryObj<{ edit: (edits: readonly string[]) => Promise<unknown> }> = {
  args: { edit: fn(() => new Promise<never>(() => undefined)) },
  render: ({ edit }) => (
    <div style={BOX}>
      <Labels labels={MAP} edit={edit} />
    </div>
  ),
  play: async ({ args, canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Add a label' }), 'risk=low{Enter}');
    await onlyWaits(canvasElement, 'Add', ['Remove team', 'Remove size']);
    await userEvent.click(canvas.getByRole('button', { name: 'Add' }));
    await userEvent.type(canvas.getByRole('textbox', { name: 'Add a label' }), '{Enter}');
    await expect(args.edit).toHaveBeenCalledOnce();
    await expect(args.edit).toHaveBeenCalledWith(['risk=low']);
  },
};

/** Add a changed value: the api's refusal is said under the field. */
export const Refused: StoryObj = {
  render: () => (
    <div style={BOX}>
      <Labels labels={MAP} edit={() => Promise.reject(new Error('team is core: pass overwrite to change it to web'))} />
    </div>
  ),
};
