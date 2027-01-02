import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import type { Trigger } from 'objects';
import { AddTrigger, AddTriggerForm } from './AddTrigger';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { floating } from '../../../.storybook/floating';

const TRIGGER = '/api/namespaces/:namespace/triggers/:name';
const WORKFLOWS = ['build', 'quick'];

/** A card trigger of the factory named `name`, selecting `labelSelector` for `workflow`. */
const held = (name: string, labelSelector: string, workflow: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Trigger',
    metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { when: { kind: 'cards', labelSelector }, target: { kind: 'Workflow', name: workflow } },
    status: { since: '2026-11-19T00:00:00.000Z', from: 'factory', quota: 'spends', quotaBy: workflow },
  }) satisfies Trigger;

/**
 * The trigger form, one story a state: blank, a trigger the factory has, refused by the api, no workflow, narrow; and the dialog's
 * write.
 */
const meta: Meta<typeof AddTriggerForm> = {
  title: 'Factory/AddTrigger',
  component: AddTriggerForm,
  args: { workflows: WORKFLOWS, held: [{ labels: 'area=cli', workflow: 'quick' }], onAdd: fn(), onCancel: fn() },
  decorators: [
    floating,
    (Story) => (
      <div className="max-w-[560px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Nothing typed: a press of Add says the labels are missing and sends nothing. */
export const Blank: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add' }));
    await expect(canvasElement.querySelector('[data-add-trigger-refusal]')).toHaveTextContent('Add labels.');
    await expect(args.onAdd).not.toHaveBeenCalled();
  },
};

/** The labels and workflow of a trigger the factory has: the form says it is the same one. */
export const Same: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.type(page.getByRole('textbox', { name: 'Labels' }), 'area=cli');
    await userEvent.click(page.getByRole('button', { name: /Starts/ }));
    await userEvent.click(await within(canvasElement.ownerDocument.body).findByRole('option', { name: 'quick' }));
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(canvasElement.querySelector('[data-add-trigger-refusal]')).toHaveTextContent('Already a trigger');
    await expect(args.onAdd).not.toHaveBeenCalled();
  },
};

/** The api's refusal, in its words, above the buttons. */
export const Refused: Story = {
  args: { error: new Error('The selector area=? is not valid: write key=value, separated by commas.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/Not added/)).toBeVisible();
  },
};

/** A factory that offers no workflow: nothing to start, so no Add. */
export const NoWorkflow: Story = {
  args: { workflows: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-trigger-none]')).toHaveTextContent('No workflows');
    await expect(within(canvasElement).queryByRole('button', { name: 'Add' })).toBeNull();
  },
};

/** A column of 360 px. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

const sent: { name: string; body: unknown }[] = [];
const closed = fn();

/**
 * The dialog open: labels and a workflow typed and Add pressed sends the api the trigger, named for its workflow, `-cards-2` where
 * taken.
 */
export const Sent: StoryObj<typeof AddTrigger> = {
  tags: ['network', 'overlay'],
  render: () => {
    const [client] = useState(() => seeded([]));
    return (
      <QueryClientProvider client={client}>
        <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
          <AddTrigger factory={FACTORY} workflows={WORKFLOWS} triggers={[held('build-cards', 'x=y', 'build')]} isOpen onClose={closed} />
        </div>
      </QueryClientProvider>
    );
  },
  parameters: {
    msw: [
      http.put(TRIGGER, async ({ request, params }) => {
        sent.push({ name: String(params.name), body: await request.json() });
        return HttpResponse.json(held(String(params.name), 'area=cli', 'build'));
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.type(await screen.findByRole('textbox', { name: 'Labels' }), ' area=cli, work=fix ');
    await userEvent.click(screen.getByRole('button', { name: /Starts/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'build' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(closed).toHaveBeenCalled());
    await expect(sent[0]).toEqual({
      name: 'build-cards-2',
      body: { when: { kind: 'cards', labelSelector: 'area=cli, work=fix' }, target: { kind: 'Workflow', name: 'build' } },
    });
  },
};
