import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { ChatEvent } from '@/lib/api/chat';
import { CHAT_DOWN, unreadChat } from '@/lib/chatFollowing';
import type { Sending } from '@/lib/chatSending';
import { UP } from '@/lib/presence';
import type { NemiaChat } from '@/lib/useNemiaChat';
import { CHAT, RESTING } from '../../../../.storybook/fixtures/chat';
import { ChatPanel } from './ChatPanel';

/**
 * Her chat's panel while something is still out: words sent and not answered, her being reached, her answering, a first read, and an ask
 * answered in words. Nothing but the wait's glyph moves here; the bubble's one move, from its send, is `Run/Talk`'s.
 */
const meta: Meta<typeof ChatPanel> = {
  title: 'Frame/ChatPanelWaits',
  args: { nemia: RESTING, presence: UP, atWork: 0, now: new Date('2026-10-15T17:40:00.000Z'), mode: 'sheet', onClose: () => undefined },
  render: (args) => (
    <div style={SHEET}>
      <ChatPanel {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof ChatPanel>;

/** Where the panel stands in its story: her side sheet's size, on its ground. */
const SHEET = { width: 400, height: 640, padding: 16, background: 'var(--md-sys-color-background)' };

/** What she said before, and what the person asked, the api having handed it to her or not yet. */
const SAID: ChatEvent = {
  kind: 'message',
  id: 'm:1',
  at: '2026-10-15T17:38:00.000Z',
  from: 'agent',
  text: 'Two runs wait on you, both at their gate.',
};
const asked = (delivered: string | null) =>
  ({
    kind: 'message',
    id: 'p:1',
    at: '2026-10-15T17:39:00.000Z',
    from: 'person',
    text: 'Which one should I read first?',
    delivered,
  }) satisfies ChatEvent;

/** Her chat holding `events`, her session open, with `over` of where she is. */
const held = (events: ChatEvent[], over: Partial<NemiaChat['state']['presence']> = {}) =>
  ({
    ...CHAT,
    state: { ...CHAT.state, events, presence: { ...CHAT_DOWN, up: true, ...over } },
  }) satisfies NemiaChat;

/** The person's words, sent and not answered. */
const SENT: Sending = {
  id: 'sending:1',
  text: 'Which one should I read first, and what does it change on the board?',
  at: '2026-10-15T17:39:00.000Z',
  known: new Set(),
};

/** The line at the talk's foot, or null where none is drawn. */
const foot = (root: HTMLElement) => root.querySelector('[data-chat-waiting]');

/** Words sent and not answered yet: they stand as the person's own bubble, which says they are being sent. */
export const SendingWords: Story = {
  args: { chat: { ...held([SAID]), sending: [SENT] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-chat-bubble="person"]')).toHaveTextContent(SENT.text);
    await expect(canvasElement.querySelector('[data-chat-sending] [data-pending]')).not.toBeNull();
    await expect(foot(canvasElement)).toBeNull();
  },
};

/** The same in a 360 px sheet: the bubble and its word stay inside it. */
export const SendingNarrow: Story = {
  ...SendingWords,
  render: (args) => (
    <div style={{ ...SHEET, width: 360 }}>
      <ChatPanel {...args} />
    </div>
  ),
  play: async (context) => {
    await SendingWords.play?.(context);
    const talk = context.canvasElement.querySelector('[role="log"]');
    await expect(talk?.scrollWidth).toBeLessThanOrEqual(talk?.clientWidth ?? 0);
  },
};

/** The api took the words and she has not been handed them: she is being reached. */
export const Reaching: Story = {
  args: { chat: held([SAID, asked(null)]) },
  play: async ({ canvasElement }) => {
    await expect(foot(canvasElement)).toHaveTextContent('Reaching her…');
  },
};

/** She has the words and her turn runs: she is answering. */
export const Answering: Story = {
  args: {
    chat: held([SAID, asked('2026-10-15T17:39:02.000Z')], { answering: true }),
    presence: { ...UP, answering: true },
  },
  play: async ({ canvasElement }) => {
    await expect(foot(canvasElement)).toHaveTextContent('Answering…');
    await expect(foot(canvasElement)?.querySelector('[data-pending]')).not.toBeNull();
  },
};

/** Her turn runs a call, which its own line shows: nothing is said twice. */
export const AnsweringAtWork: Story = {
  args: {
    chat: held(
      [
        SAID,
        asked('2026-10-15T17:39:02.000Z'),
        { kind: 'call', id: 'c:1', at: '2026-10-15T17:39:10.000Z', tool: 'Read', sentence: 'Read the first gate', state: 'running' },
      ],
      { answering: true },
    ),
    presence: { ...UP, answering: true },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('Read the first gate');
    await expect(foot(canvasElement)).toBeNull();
  },
};

/** Her chat's first read is out: the talk's shape, no greeting, and nothing said of where she is. */
export const FirstRead: Story = {
  args: { chat: { ...CHAT, state: unreadChat(true) }, nemia: undefined, presence: { ...UP, down: true } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-chat-reading]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-chat-empty]')).toBeNull();
    await expect(canvasElement.querySelector('[data-chat-where]')).toHaveTextContent('Reading…');
  },
};

/** Her question answered in the composer's words, which are still out: they stand under it. */
export const WordsAnswering: Story = {
  args: {
    chat: {
      ...held([
        {
          kind: 'question',
          id: 'q:call-1',
          call: 'call-1',
          at: '2026-10-15T17:40:00.000Z',
          text: 'What should the board show?',
          questions: [
            {
              question: 'What should the board show?',
              header: 'Summary',
              options: [{ label: 'The first line', description: 'Cut at a word.', recommended: false }],
              multiSelect: false,
            },
          ],
        },
      ]),
      answers: new Map([
        ['call-1', { picks: [{ question: 'What should the board show?', words: 'Only the title' }], write: { kind: 'out' }, tries: 1 }],
      ]),
    },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-chat-answering]')).toHaveTextContent('Only the title');
  },
};
