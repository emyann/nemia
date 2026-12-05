import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { NemiaLevel } from '@/lib/api/nemia';
import { unreadChat } from '@/lib/chatFollowing';
import { UP } from '@/lib/presence';
import type { NemiaChat } from '@/lib/useNemiaChat';
import { ChatPanel } from './ChatPanel';

/** Her chat's panel in her side sheet: her header, a band where she is not there to talk to, her greeting or her talk, and the composer. */
const meta: Meta<typeof ChatPanel> = {
  title: 'Frame/ChatPanel',
  args: { atWork: 0, now: new Date('2026-10-15T17:40:00.000Z'), mode: 'sheet', onClose: () => undefined },
};
export default meta;

/** Where the panel stands in its story: her side sheet's size, on its ground. */
const SHEET = { width: 400, height: 640, padding: 16, background: 'var(--md-sys-color-background)' };

/** Her chat read, nothing said yet, every press doing nothing. */
const CHAT: NemiaChat = {
  state: unreadChat(false),
  kept: null,
  answers: new Map(),
  stopping: null,
  send: () => undefined,
  answer: () => undefined,
  stop: () => undefined,
  sendKept: () => undefined,
  editKept: () => undefined,
  discardKept: () => undefined,
  markRead: () => undefined,
};

/** Where she is: Manual, no task of hers open, a message to wake her. */
const RESTING: NemiaLevel = {
  level: 'manual',
  since: '2026-10-15T12:00:00.000Z',
  task: null,
  phase: null,
  sessionId: null,
  reach: [],
  bridge: null,
  state: 'resting',
  outdated: false,
  spend: null,
  allows: [],
  factories: [],
  untrusted: null,
  unkept: null,
};

/** The panel drawn in her sheet. */
const render: StoryObj<typeof ChatPanel>['render'] = (args) => (
  <div style={SHEET}>
    <ChatPanel {...args} />
  </div>
);

/** Resting: her header says so, no band says she stopped, and the composer says a message wakes her. */
export const Resting: StoryObj<typeof ChatPanel> = {
  args: { chat: CHAT, nemia: RESTING, presence: { ...UP, resting: true } },
  render,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-band="cannot-start"]')).toBeNull();
    await expect(canvasElement.querySelector('[placeholder]')?.getAttribute('placeholder')).toBe('Write to her; your message wakes her');
  },
};

/** Cannot start: the keeper's last beat failed, so no message wakes her; the band holds its words. */
export const CannotStart: StoryObj<typeof ChatPanel> = {
  args: {
    chat: CHAT,
    nemia: {
      ...RESTING,
      state: 'unkept',
      unkept: { message: 'The runtime refused her task: mend its file.', since: '2026-10-15T12:05:00.000Z' },
    },
    presence: { ...UP, down: true, cannotStart: 'The runtime refused her task: mend its file.' },
  },
  render,
  play: async ({ canvasElement }) => {
    const band = canvasElement.querySelector('[data-band="cannot-start"]');
    await expect(band?.textContent).toContain('The runtime refused her task');
    await expect(canvasElement.querySelector('[data-band="stopped"]')).toBeNull();
  },
};

/** She is answering and the stop was refused: the api's words under the composer, and the stop is there to press again. */
export const StopRefused: StoryObj<typeof ChatPanel> = {
  args: {
    chat: { ...CHAT, stopping: { kind: 'refused', error: new Error('Her turn was over by the time the stop reached the api.') } },
    nemia: RESTING,
    presence: { ...UP, answering: true },
  },
  render,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent('Her turn was over');
    await expect(canvasElement.querySelector('[data-chat-button="stop"]')).toBeEnabled();
  },
};

/** Her turn was over by the time the stop reached the api: the refusal is not drawn, there being no turn left to stop. */
export const StopRefusedOver: StoryObj<typeof ChatPanel> = {
  args: {
    chat: { ...CHAT, stopping: { kind: 'refused', error: new Error('Her turn was over by the time the stop reached the api.') } },
    nemia: RESTING,
    presence: UP,
  },
  render,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
    await expect(canvasElement.querySelector('[data-chat-button="stop"]')).toBeNull();
  },
};

/** Her one question waits and the words answering it were refused: the api's words under the ask, the words back in the composer. */
export const WordsRefused: StoryObj<typeof ChatPanel> = {
  args: {
    chat: {
      ...CHAT,
      state: {
        ...CHAT.state,
        events: [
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
        ],
      },
      answers: new Map([
        [
          'call-1',
          {
            picks: [{ question: 'What should the board show?', words: 'Only the title' }],
            write: { kind: 'refused', error: new Error('The ask was answered already.') },
            tries: 1,
          },
        ],
      ]),
    },
    nemia: RESTING,
    presence: UP,
  },
  render,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent('The ask was answered already.');
    await expect(canvasElement.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message to Nemia"]')?.value).toBe('Only the title');
  },
};
