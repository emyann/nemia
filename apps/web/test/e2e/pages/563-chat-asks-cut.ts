import path from 'node:path';
import { chatFieldOf, herChat, openChat, photograph, themeOf, type HerAsk } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** A question of hers with two choices, planted under `id`. */
const ask = (id: string, header: string, words: string) => ({
  id,
  questions: [
    {
      question: words,
      header,
      options: [
        { label: 'Cut it on read', description: 'The first line, cut at a word.', recommended: true },
        { label: 'First line as it is', description: 'The board cuts it by its layout.', recommended: false },
      ],
    },
  ],
});

/** The ask her call stopped waiting for, and the one that still waits. */
const CUT = { ...ask('call-cut', 'Old', 'What did the board show as a closeout’s line before?'), cut: true } satisfies HerAsk;
const OPEN = ask('call-open', 'Summary', 'What the board shows as an old closeout’s one line?') satisfies HerAsk;

export default {
  /**
   * A question of hers whose call stopped waiting before anyone answered, beside one that still waits. The cut one says so: its tag
   * reads closed, it draws no choices and no Answer, and it is not the asking tag. The open one is drawn as it always is, with its
   * Answer, and the composer invites words for it alone. The cut is planted where the orchestrator's keeper writes it (the chat's
   * `asks-closed.jsonl`), and the board reads it through the api's stream. Her task, her level and her chat's files are taken back after.
   */
  name: 'chat-asks-cut',
  route: '/',
  expect: async (page) => {
    const back = herChat({ session: 'up', said: [{ text: 'I asked two things; the first no longer matters.' }], asks: [CUT, OPEN] });
    try {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const panel = await openChat(page);
      const cut = panel.locator('[data-chat-ask="form"]', { has: page.locator('[data-chat-tag="closed"]') });
      await expectVisible(cut, 'the ask her call stopped waiting for is drawn, its tag saying closed');
      await expectCount(cut.locator('[data-chat-tag="asking"]'), 0, 'it does not say it is asking');
      await expectCount(cut.getByRole('button', { name: 'Answer', exact: true }), 0, 'and it has no Answer to press');
      await expectCount(cut.locator('[data-chat-option]'), 0, 'nor choices to make');
      const open = panel.locator('[data-chat-ask="form"]', { has: page.locator('[data-chat-tag="asking"]') });
      await expectCount(open, 1, 'the ask that still waits is the only one that says asking');
      await expectVisible(open.getByRole('button', { name: 'Answer', exact: true }), 'and it keeps its Answer');
      const said = await chatFieldOf(page).getAttribute('placeholder');
      if (said !== 'Or answer in your own words')
        throw new Refused(`the composer invites words for the open ask alone — it says ${JSON.stringify(said)}`);
      await settled(page);
      await photograph(page, path.join(OUT, `chat-asks-cut-${await themeOf(page)}.png`), { fullPage: true });
    } finally {
      back();
    }
  },
} satisfies PageSpec;
