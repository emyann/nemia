import type { ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { RankWord } from './RankWord';
import { keyForm, models } from '../../../.storybook/fixtures/reviewer';
import { scales } from '../../../.storybook/scales';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** Whether what the api serves of the scales is read, and the words drawn. */
type Args = { read: boolean; words: readonly ComponentProps<typeof RankWord>[] };

/** The harness the store runs by default, and another, each as the api serves it with its fence's words by their rank. */
const [usual, other] = keyForm.harnesses;

/** An effort's or a mode's word with its level before it, as the one-line summaries and the facts of a step write it. Nothing moves. */
const meta: Meta<Args> = {
  title: 'Run/RankWord',
  args: {
    read: true,
    words: [
      { scale: 'effort', word: 'high', harness: usual.harness, model: models.harnesses[0].models[0].id },
      { scale: 'fence', word: usual.fence[5].word, harness: null },
      { scale: 'fence', word: other.fence[0].word, harness: other.harness },
    ],
  },
  render: ({ read, words }) => (
    <QueryClientProvider client={seeded(read ? scales : [])}>
      <div className="flex w-80 flex-col gap-2 p-4">
        {words.map((one) => (
          <Body key={one.word} size="medium" component="span" className="font-mono">
            <RankWord {...one} />
          </Body>
        ))}
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

/** Each line's words, and its level as a screen reader hears it, null where it draws none. */
const lines = (canvas: HTMLElement) =>
  [...canvas.querySelectorAll('.font-mono')].map((line) => [
    line.textContent,
    line.querySelector('[data-level]')?.getAttribute('aria-label') ?? null,
  ]);

/** Its scale read: the model's efforts, the default harness's modes by their rank, another harness's sandboxes. */
export const Read: StoryObj<Args> = {
  play: async ({ canvasElement }) => {
    await expect(lines(canvasElement)).toEqual([
      ['high', '3 of 5'],
      [usual.fence[5].word, '5 of 6'],
      [other.fence[0].word, '1 of 3'],
    ]);
  },
};

/** Its scale still read: the word alone. */
export const Reading: StoryObj<Args> = {
  args: { read: false },
  play: async ({ canvasElement }) => {
    await expect(lines(canvasElement)).toEqual([
      ['high', null],
      [usual.fence[5].word, null],
      [other.fence[0].word, null],
    ]);
  },
};

/** A word its scale does not list: the word alone, never drawn as the lowest. */
export const Unlisted: StoryObj<Args> = {
  args: { words: [{ scale: 'effort', word: "harness's own", harness: null }] },
  play: async ({ canvasElement }) => {
    await expect(lines(canvasElement)).toEqual([["harness's own", null]]);
  },
};
