import type { ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { keyFormQuery } from '@/lib/api/builder';
import { modelsQuery } from '@/lib/api/models';
import { RankWord } from './RankWord';
import { keyForm, models } from '../../../.storybook/fixtures/reviewer';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** Whether what the api serves of the scales is read, and the words drawn. */
type Args = { read: boolean; words: readonly ComponentProps<typeof RankWord>[] };

/** An effort's or a mode's word with its level before it, as the one-line summaries and the facts of a step write it. Nothing moves. */
const meta: Meta<Args> = {
  title: 'Run/RankWord',
  args: {
    read: true,
    words: [
      { scale: 'effort', word: 'high', harness: 'claude', model: 'claude-opus-5-5' },
      { scale: 'fence', word: 'auto', harness: null },
      { scale: 'fence', word: 'read-only', harness: 'codex' },
    ],
  },
  render: ({ read, words }) => (
    <QueryClientProvider
      client={seeded(
        read
          ? [
              [keyFormQuery.queryKey, keyForm],
              [modelsQuery.queryKey, models],
            ]
          : [],
      )}
    >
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
      ['auto', '5 of 6'],
      ['read-only', '1 of 3'],
    ]);
  },
};

/** Its scale still read: the word alone. */
export const Reading: StoryObj<Args> = {
  args: { read: false },
  play: async ({ canvasElement }) => {
    await expect(lines(canvasElement)).toEqual([
      ['high', null],
      ['auto', null],
      ['read-only', null],
    ]);
  },
};

/** A word its scale does not list: the word alone, never drawn as the lowest. */
export const Unlisted: StoryObj<Args> = {
  args: { words: [{ scale: 'effort', word: "harness's own", harness: 'claude' }] },
  play: async ({ canvasElement }) => {
    await expect(lines(canvasElement)).toEqual([["harness's own", null]]);
  },
};
