import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { AddSchedule, AddScheduleForm } from './AddSchedule';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { floating } from '../../../.storybook/floating';

const SCHEDULE = '/api/namespaces/:namespace/schedules/:name';
const WORKFLOWS = ['build', 'quick', 'janitor'];

/**
 * The schedule form, one story a state: blank, a cron read, every workflow scheduled, refused by the api, narrow; and the dialog's
 * write.
 */
const meta: Meta<typeof AddScheduleForm> = {
  title: 'Factory/AddSchedule',
  component: AddScheduleForm,
  args: { workflows: WORKFLOWS, scheduled: ['janitor'], onAdd: fn(), onCancel: fn() },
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

/** Nothing picked: a press of Add says to pick the workflow, and the one already scheduled is not offered. */
export const Blank: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(canvasElement.querySelector('[data-add-schedule-refusal]')).toHaveTextContent('Pick a workflow.');
    await expect(args.onAdd).not.toHaveBeenCalled();
    await userEvent.click(page.getByRole('button', { name: /Workflow/ }));
    const options = await within(canvasElement.ownerDocument.body).findAllByRole('option');
    await expect(options.map((one) => one.textContent)).toEqual(['build', 'quick']);
  },
};

/** A cron typed: the line under it says it in words. */
export const CronRead: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: 'When (cron)' }), '0 9 * * 1-5');
    await expect(canvasElement).toHaveTextContent('At 09:00 AM, Monday through Friday');
  },
};

/** Every workflow has a schedule: the form says so and offers no Add. */
export const AllScheduled: Story = {
  args: { scheduled: WORKFLOWS },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-schedule-none]')).toHaveTextContent('Every workflow has a schedule.');
    await expect(within(canvasElement).queryByRole('button', { name: 'Add' })).toBeNull();
  },
};

/** The api's refusal of a cron, in its words, above the buttons. */
export const Refused: Story = {
  args: { error: new Error('The cron "soon" is not valid: write five or six fields.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/Not added/)).toBeVisible();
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

/** The dialog open: a workflow, a cron and a brief typed and Add pressed sends the api the schedule, with no zone where none is typed. */
export const Sent: StoryObj<typeof AddSchedule> = {
  tags: ['network', 'overlay'],
  render: () => {
    const [client] = useState(() => seeded([]));
    return (
      <QueryClientProvider client={client}>
        <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
          <AddSchedule factory={FACTORY} workflows={WORKFLOWS} scheduled={['janitor']} isOpen onClose={closed} />
        </div>
      </QueryClientProvider>
    );
  },
  parameters: {
    msw: [
      http.put(SCHEDULE, async ({ request, params }) => {
        sent.push({ name: String(params.name), body: await request.json() });
        return HttpResponse.json({
          apiVersion: 'nemia/v1',
          kind: 'Schedule',
          metadata: { name: String(params.name), namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
          spec: { cron: '0 9 * * 1-5', brief: 'Read the stats' },
          status: { since: '2026-11-19T00:00:00.000Z' },
        });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole('button', { name: /Workflow/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'quick' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'When (cron)' }), '0 9 * * 1-5');
    await userEvent.type(screen.getByRole('textbox', { name: 'Brief' }), ' Read the stats ');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(closed).toHaveBeenCalled());
    await expect(sent[0]).toEqual({ name: 'quick', body: { cron: '0 9 * * 1-5', brief: 'Read the stats' } });
  },
};
