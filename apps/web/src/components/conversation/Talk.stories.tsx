import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { Button } from 'ui/ds';
import type { ConversationItem } from '@/lib/conversation';
import { Talk, TalkEmpty } from './Talk';

/**
 * The family's talk: an item of every kind at once, the line over what is new, a message being written, the
 * empty shell, words just sent, which rise in once and stand still when they are taken, a line for what is under way, and a box made
 * shorter under a person at the latest. The move is
 * read by `test/e2e/motion.test.ts`, moving and still.
 */
const meta: Meta = { title: 'Run/Talk' };
export default meta;

/** Where a talk stands in its story: a panel's width and a panel's height, on the card's ground. */
const PANEL = { width: 460, height: 420, padding: 16, background: 'var(--md-sys-color-surface-container-low)', display: 'flex' };

/** What a caller of the talk draws itself, here a question of hers in her own words. */
type Own = { words: string };

const ITEMS: ConversationItem<Own>[] = [
  {
    kind: 'said',
    id: 'p:1',
    who: 'You',
    at: '2026-10-15T17:40:00.000Z',
    text: 'What is waiting on me?',
    markdown: false,
    yours: true,
    links: [],
  },
  {
    kind: 'work',
    id: 'w:1',
    running: false,
    ms: 134_000,
    counts: 'call',
    lines: [
      { id: 'l:1', tool: 'Read', sentence: 'Read the inbox', fact: '16 cards', state: 'done' },
      { id: 'l:2', tool: 'Grep', sentence: 'Read the runs that wait', fact: '2 gates', state: 'done' },
    ],
  },
  {
    kind: 'said',
    id: 'm:1',
    who: 'Nemia',
    at: '2026-10-15T17:42:14.000Z',
    text: 'Two gates wait on you: the run and the card.',
    markdown: true,
    yours: false,
    links: [
      { words: 'the run', href: '/runs/r-1' },
      { words: 'the card', href: '/inbox/c-2' },
    ],
  },
  { kind: 'note', id: 's:1', what: 'session', words: 'A session of hers began — her 4' },
  { kind: 'own', id: 'q:1', own: { words: 'Which of the two shall I land first?' } },
];

/** What the caller draws for an `own` item of its own. */
const drawOwn = (own: Own) => (
  <div data-own className="border border-outline-variant px-3.5 py-2.5 text-body-medium text-on-surface">
    {own.words}
  </div>
);

/** An item of every kind at once: the person's words, a folded turn, the agent's words with links, a quiet note, and the caller's own. */
export const EveryKind: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Talk
        items={ITEMS}
        marks="chat"
        label="Nemia's talk"
        backLabel="Earlier messages"
        newAt={null}
        unread={0}
        readable={null}
        onRead={() => {}}
        drawOwn={drawOwn}
      />
    </div>
  ),
};

/** The same talk with the line that says what is new, over the first item the person has not read. */
export const WhatIsNew: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Talk
        items={ITEMS}
        marks="chat"
        label="Nemia's talk"
        backLabel="Earlier messages"
        newAt="m:1"
        unread={2}
        readable="m:1"
        onRead={() => {}}
        drawOwn={drawOwn}
      />
    </div>
  ),
};

/** A message being written, under the items, until the whole of it takes its place. */
export const BeingWritten: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <Talk
        items={ITEMS}
        marks="chat"
        label="Nemia's talk"
        backLabel="Earlier messages"
        newAt={null}
        unread={0}
        readable={null}
        onRead={() => {}}
        drawOwn={drawOwn}
        writing="I am reading the second gate now, and I will"
      />
    </div>
  ),
};

/** The empty shell, holding a greeting of the caller's own. */
export const Empty: StoryObj = {
  render: () => (
    <div style={PANEL}>
      <TalkEmpty marks="chat">
        <div className="flex flex-col gap-2 px-0.5 pt-4">
          <h3 className="text-title-medium text-on-surface">I keep your factories running.</h3>
          <p className="text-body-medium text-on-surface-variant">
            Ask what waits on you, tell me what to start, or ask why a run stopped.
          </p>
        </div>
      </TalkEmpty>
    </div>
  ),
};

/** Words of the person's, the `n`th: being sent, or taken, under the id the conversation gives them. */
const words = (n: number, sending: boolean) =>
  ({
    kind: 'said',
    id: sending ? `sending:${n}` : `p:sent-${n}`,
    who: 'You',
    at: '2026-10-15T17:43:00.000Z',
    text: `Land the run first, then the card (${n}).`,
    markdown: false,
    yours: true,
    links: [],
    ...(sending ? { sending: true as const } : {}),
  }) satisfies ConversationItem<Own>;

/** Words sent: they rise in from the send and say they are being sent; taken, they stand where they stood. */
export const Sent: StoryObj<{ taken: number }> = {
  args: { taken: 0 },
  render: ({ taken: from }) => {
    const [sent, setSent] = useState(from);
    const [taken, setTaken] = useState(from);
    const own = Array.from({ length: sent }, (_, at) => words(at + 1, at >= taken));
    return (
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <Button variant="outlined" size="xsmall" onPress={() => setSent(sent + 1)}>
            Send
          </Button>
          <Button variant="outlined" size="xsmall" onPress={() => setTaken(sent)}>
            Take
          </Button>
        </div>
        <div style={PANEL}>
          <Talk
            items={[...ITEMS.slice(0, 3), ...own]}
            marks="chat"
            label="Nemia's talk"
            backLabel="Earlier messages"
            newAt={null}
            unread={0}
            readable={null}
            onRead={() => {}}
          />
        </div>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Take' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-chat-sending]')).toBeNull());
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-chat-sending]')).toHaveTextContent('Sending…'));
    await expect(canvas.getAllByText(/^Land the run first/)).toHaveLength(2);
    atRest();
  },
};

/** Something is under way with nothing of it to draw yet: the caller's words, under all the rest. */
export const Waiting: StoryObj<{ waiting: string }> = {
  args: { waiting: 'Answering…' },
  render: ({ waiting }) => (
    <div style={PANEL}>
      <Talk
        items={ITEMS.slice(0, 1)}
        marks="chat"
        label="Nemia's talk"
        backLabel="Earlier messages"
        newAt={null}
        unread={0}
        readable={null}
        onRead={() => {}}
        waiting={waiting}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-chat-waiting]')).toHaveTextContent('Answering…');
  },
};

/**
 * A box made shorter, and shorter again before the browser has said the talk's own scroll, as lines the frame draws over a page come one
 * after the other: the person scrolled nothing, so the talk stays at its latest and offers no way back to it.
 */
export const MadeShorter: StoryObj<{ height: number }> = {
  args: { height: 320 },
  render: ({ height }) => (
    <div data-panel style={{ ...PANEL, height }}>
      <Talk
        items={ITEMS}
        marks="chat"
        label="Nemia's talk"
        backLabel="Earlier messages"
        newAt={null}
        unread={0}
        readable={null}
        onRead={() => {}}
        drawOwn={drawOwn}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const panel = canvasElement.querySelector<HTMLElement>('[data-panel]')!;
    const talk = canvasElement.querySelector<HTMLElement>('[data-chat-talk]')!;
    const past = () => Math.round(talk.scrollHeight - talk.scrollTop - talk.clientHeight);
    await waitFor(() => expect([talk.scrollTop > 0, past()]).toEqual([true, 0]));
    const heights = [220, 180];
    const shorter = () => {
      const height = heights.shift();
      if (height === undefined) window.removeEventListener('scroll', shorter, true);
      else panel.style.height = `${height}px`;
    };
    window.addEventListener('scroll', shorter, true);
    panel.style.height = '260px';
    await waitFor(() => expect([heights.length, past()]).toEqual([0, 0]));
    await waitFor(() => expect(talk).toHaveAttribute('data-chat-talk', 'latest'));
    await expect(canvasElement.querySelector('[data-chat-jump]')).toBeNull();
  },
};
