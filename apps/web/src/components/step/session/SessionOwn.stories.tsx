import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { SaidAway } from './saidAway';
import { SessionOwn } from './SessionOwn';

/** What a step's session has that the one turn shape has none for: its brief folded on the look's trace, its told words, its closeout. */
const meta: Meta<typeof SessionOwn> = { title: 'Run/SessionOwn', args: { marks: 'session' } };
export default meta;

/** Where an item stands in its story: a panel's width, on the card's ground, laid out as the talk lays its items out. */
const PANEL = {
  width: 460,
  padding: 16,
  background: 'var(--md-sys-color-surface-container-low)',
  display: 'flex',
  flexDirection: 'column' as const,
};

/** The brief it was told, folded to the trace's line; opened, its words. */
export const Brief: StoryObj<typeof SessionOwn> = {
  args: { own: { what: 'brief', text: '# Implement\n\nBuild the change the spec describes, with the tests that prove it.' } },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(canvasElement.querySelector('[data-slot="trace-collapsible-trigger"]')!);
    await expect(canvasElement).toHaveTextContent('Build the change the spec describes');
  },
  render: (args) => (
    <div style={PANEL}>
      <SessionOwn {...args} />
    </div>
  ),
};

/** The person's words told to it while it ran, at the right, once they reached it. */
export const Told: StoryObj<typeof SessionOwn> = {
  args: {
    own: {
      what: 'told',
      at: '2026-10-15T17:40:00.000Z',
      attempt: 1,
      text: 'Leave the e2e for the round after.',
      arrived: '2026-10-15T17:41:00.000Z',
      who: { kind: 'you' },
      stands: 'running',
      justSent: false,
    },
  },
  render: (args) => (
    <div style={PANEL}>
      <SessionOwn {...args} />
    </div>
  ),
};

/** What was said to it before it started. */
const AHEAD = [
  { text: 'Leave the e2e for the round after.', who: { kind: 'you' }, stands: 'before' },
  { text: 'Keep the old route.', who: { kind: 'you' }, stands: 'kept' },
  { text: 'The header is mine, I will move it.', who: { kind: 'person', name: 'ann' }, stands: 'kept' },
  { text: 'The fixture moved to the kit.', who: { kind: 'agent', name: 'operator' }, stands: 'kept' },
] as const;

/** Words said before it started, kept or read by it since: yours at the right, another person's and an agent's at the left, by name. */
export const ToldAhead: StoryObj<typeof SessionOwn> = {
  render: ({ marks }) => (
    <div style={{ ...PANEL, gap: 16 }}>
      {AHEAD.map((words) => (
        <SessionOwn
          key={words.text}
          marks={marks}
          own={{ what: 'told', at: '2026-10-15T17:30:00.000Z', attempt: 1, arrived: null, justSent: false, ...words }}
        />
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/You said, before it started/)).toBeVisible();
    await expect(canvas.getByText(/You said, kept until it starts/)).toBeVisible();
    await expect(canvas.getByText(/ann said, kept until it starts/)).toBeVisible();
    await expect(canvas.getByText(/operator · agent, kept until it starts/)).toBeVisible();
  },
};

/** Where the step's page is, at what it said. */
const SAID_AT = '/runs/r-1/steps/implement?chip=report';

/** Its closeout: that it signed off, and how, linking to what it said on the step's page. */
export const Closeout: StoryObj<typeof SessionOwn> = {
  args: {
    own: {
      what: 'closeout',
      call: {
        id: 'c-1',
        at: '2026-10-15T17:50:00.000Z',
        name: 'StructuredOutput',
        input: { outcome: 'done', summary: 'Built the change and its tests.' },
        result: null,
      },
    },
  },
  play: async ({ canvas }) => expect(canvas.getByRole('link', { name: 'Read it' })).toHaveAttribute('href', SAID_AT),
  render: (args) => (
    <div style={PANEL}>
      <SaidAway value={{ href: SAID_AT }}>
        <SessionOwn {...args} />
      </SaidAway>
    </div>
  ),
};
