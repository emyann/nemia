import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { UP, type Presence } from '@/lib/presence';
import { NemiaFace } from './NemiaFace';
import { NemiaRailFace } from './NemiaRailFace';

/** Nemia's face as the rail draws it: closed, with cues in its tooltip, open and ringed, and on her own page; and each face she wears. */
const meta: Meta = { title: 'Frame/NemiaRailFace' };
export default meta;

/** Where a face stands in its story: the rail's ground, as wide as the narrow rail. */
const AROUND = { display: 'inline-flex', justifyContent: 'center', width: 96, padding: 24, background: 'var(--surface)' };

/** Her face for `presence`, open or not, on her page or not. */
const at = (presence: Presence, open: boolean, ownsChat = false) => ({
  render: () => (
    <div style={AROUND}>
      <NemiaRailFace presence={presence} open={open} ownsChat={ownsChat} onToggle={() => undefined} />
    </div>
  ),
});

/** Closed, at rest: her dot alive, no tooltip. */
export const Closed = at(UP, false);

/** Closed with two cues: the dot in the first's hue, both in the tooltip on hover or focus. */
export const TwoCues = at({ ...UP, runsWaiting: 2, answering: true }, false);

/** Her sheet open: ringed, the press target's corner the face's own, not the kit button's square one. */
export const Open = {
  ...at(UP, true),
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const press = canvasElement.querySelector('[data-nemia-face-button]');
    await expect(getComputedStyle(press as Element).borderRadius).toBe('14px');
  },
};

/** Down: the dot at rest. */
export const Down = at({ ...UP, down: true }, false);

/** On her own page: ringed, a link to the page it is. */
export const OnHerPage = at(UP, false, true);

/** Each of her six expressions, by the presence that gives it: up, answering, a run waiting, an answer unread, down, a message not sent. */
export const EveryExpression: StoryObj<{ presences: readonly Presence[] }> = {
  args: {
    presences: [
      UP,
      { ...UP, answering: true },
      { ...UP, runsWaiting: 2 },
      { ...UP, unread: 1 },
      { ...UP, down: true },
      { ...UP, notSent: true },
    ],
  },
  render: ({ presences }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: 24, background: 'var(--surface)' }}>
      {presences.map((presence, k) => (
        <NemiaFace key={k} presence={presence} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const faces = [...canvasElement.querySelectorAll('[data-nemia-face]')].map((face) => face.getAttribute('data-nemia-face'));
    await expect(faces).toEqual(['idle', 'thinking', 'surprised', 'happy', 'sleepy', 'unsure']);
  },
};
