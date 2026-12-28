import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { UP } from '@/lib/presence';
import type { NemiaChat } from '@/lib/useNemiaChat';
import { CHAT, RESTING } from '../../../../.storybook/fixtures/chat';
import { ChatPanel } from './ChatPanel';

/** Her chat's panel in her side sheet: her header, a band where she is not there to talk to, her greeting or her talk, and the composer. */
const meta: Meta<typeof ChatPanel> = {
  title: 'Frame/ChatPanel',
  args: { atWork: 0, now: new Date('2026-10-15T17:40:00.000Z'), mode: 'sheet', onClose: () => undefined },
};
export default meta;

/** Where the panel stands in its story: her side sheet's size, on its ground. */
const SHEET = { width: 400, height: 640, padding: 16, background: 'var(--md-sys-color-background)' };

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
    await expect(canvasElement.querySelector('[placeholder]')?.getAttribute('placeholder')).toBe('Write to wake her');
    await expect(canvasElement.querySelector('[data-chat-tag="work"]'), 'nothing runs, so no tag is violet').toBeNull();
  },
};

/** Two sessions run: her greeting's tag says so in violet. */
export const AtWork: StoryObj<typeof ChatPanel> = {
  args: { chat: CHAT, nemia: RESTING, presence: UP, atWork: 2 },
  render,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-chat-tag="work"]')).toHaveTextContent('2 at work');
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

/** Two messages that did not go: the older lost, the newer refused, each with its own presses. */
export const TwoNotSent: StoryObj<typeof ChatPanel> = {
  args: {
    chat: {
      ...CHAT,
      state: {
        ...CHAT.state,
        events: [
          { kind: 'message', id: 'm:1', at: '2026-10-15T17:38:00.000Z', from: 'agent', text: 'Two runs wait on you, both at their gate.' },
        ],
      },
      kept: [
        { text: 'Land the first and hold the second.', at: '2026-10-15T17:39:00.000Z' },
        { text: 'Then start the kit cards.', at: '2026-10-15T17:39:30.000Z', refused: 'Her outbox is full: wait for her.' },
      ],
    },
    nemia: RESTING,
    presence: { ...UP, notSent: true },
  },
  render,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-chat-kept]')).toHaveLength(2);
    await expect(canvasElement.querySelectorAll('[data-band="lost"]')).toHaveLength(1);
    await expect(canvasElement.querySelector('textarea[aria-label="Message to Nemia"]')).toBeVisible();
  },
};

/** One question of hers waits for words, and a page asked her about a factory: the words wait in the focused composer. */
const ASKED: NemiaChat = {
  ...CHAT,
  draft: { words: 'In the factory shop, from 2026-12-05 to 2026-12-11: What changed, and what should I fix first?', id: 1 },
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
};

/** A page asked her while one question of hers waits: the words wait in the focused composer. */
export const Asked: StoryObj<typeof ChatPanel> = {
  args: { chat: ASKED, nemia: RESTING, presence: UP },
  render,
  play: async ({ canvasElement }) => {
    const field = canvasElement.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message to Nemia"]');
    await waitFor(() => expect(field).toHaveFocus());
    await expect(field?.value).toBe(ASKED.draft?.words);
  },
};

/**
 * An answer the api refused is waiting to be put back, and a page asked her: the asked words win the composer, and Enter sends them as
 * a message, filing no answer to her question.
 */
export const AskedSends: StoryObj<typeof ChatPanel> = {
  args: {
    chat: {
      ...ASKED,
      send: fn(),
      answer: fn(),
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
  play: async ({ canvasElement, args }) => {
    const field = canvasElement.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message to Nemia"]');
    await waitFor(() => expect(field).toHaveFocus());
    await expect(field?.value).toBe(ASKED.draft?.words);
    await userEvent.keyboard('{Enter}');
    await expect(args.chat.send).toHaveBeenCalledWith(ASKED.draft?.words);
    await expect(args.chat.answer).not.toHaveBeenCalled();
  },
};

/** The same in a 360 px sheet: the composer holds the words whole, inside the sheet. */
export const AskedNarrow: StoryObj<typeof ChatPanel> = {
  args: Asked.args,
  render: (args) => (
    <div style={{ ...SHEET, width: 360 }}>
      <ChatPanel {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const field = canvasElement.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message to Nemia"]');
    await waitFor(() => expect(field).toHaveFocus());
    await expect(field?.value).toBe(ASKED.draft?.words);
  },
};
