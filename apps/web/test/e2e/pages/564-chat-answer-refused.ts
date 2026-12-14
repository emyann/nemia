import path from 'node:path';
import { herChat, openChat, photograph, refusal as statusOf, themeOf, type HerAsk } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, watch } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** Where her question is answered. */
const ANSWER = '/api/nemia/chat/answer';

/** The words the api refuses it with, in the shape it writes a refusal. */
const WHY = 'That ask was answered already: read her chat again before answering a second time.';

/** The choice the person makes. */
const CHOSE = 'Cut it on read';

/** Her one question, two choices. */
const ASK: HerAsk = {
  id: 'call-refused',
  questions: [
    {
      question: 'What the board shows as an old closeout’s one line?',
      header: 'Summary',
      options: [
        { label: CHOSE, description: 'The first line, cut at a word.', recommended: true },
        { label: 'First line as it is', description: 'The board cuts it by its layout.', recommended: false },
      ],
    },
  ],
};

export default {
  /**
   * An answer the api refuses. The Answer shows it is out while the write is held (disabled, with the pending mark), then the api's
   * words stand under the form verbatim, the choice kept and the Answer there to press again; a second press goes to the real api and
   * the ask reads answered. Its one refusal is the point, so its page counts exactly it, in a page of its own. The refusal is this
   * page's, written in the shape the api writes one, since a real one cannot be staged without racing her stream. Her chat's files are
   * taken back after.
   */
  name: 'chat-answer-refused',
  route: '/',
  expect: async (page) => {
    const back = herChat({ session: 'up', said: [{ text: 'I need one answer from you.' }], asks: [ASK] });
    const refused = await page.context().newPage();
    let release: () => void = () => undefined;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let asked = 0;
    try {
      const { problems } = watch(refused);
      await refused.route(
        (url) => url.pathname === ANSWER,
        async (route) => {
          asked += 1;
          if (asked > 1) return route.continue();
          await released;
          return route.fulfill({ status: 409, json: statusOf(409, WHY) });
        },
      );
      await refused.goto(page.url(), { waitUntil: 'load' });
      await idle(refused);
      const panel = await openChat(refused);
      const ask = panel.locator('[data-chat-ask="form"]');
      await ask.locator(`[data-chat-option="${CHOSE}"]`).click();
      const answer = ask.getByRole('button', { name: 'Answer', exact: true });
      await answer.click();
      await expectVisible(answer.locator('[data-pending]'), 'while the write is out, the Answer shows the pending mark');
      if (!(await answer.isDisabled())) throw new Refused('and takes no second press');
      await settled(refused);
      await photograph(refused, path.join(OUT, `chat-answer-refused-pending-${await themeOf(refused)}.png`), { fullPage: true });

      release();
      const refusal = ask.locator('[data-refused]');
      await expectVisible(refusal, 'the api refused it, and the ask says so beside the form');
      if (!(await refusal.textContent())?.includes(WHY))
        throw new Refused(`in the api's words — it says ${JSON.stringify(await refusal.textContent())}`);
      await expectCount(answer.locator('[data-pending]'), 0, 'the pending mark is gone');
      if (await answer.isDisabled()) throw new Refused('and the Answer can be pressed again');
      await expectVisible(ask.locator(`[data-chat-option="${CHOSE}"][data-selected]`), 'with the choice kept');
      await settled(refused);
      await photograph(refused, path.join(OUT, `chat-answer-refused-refused-${await themeOf(refused)}.png`), { fullPage: true });

      await answer.click();
      await expectVisible(
        panel.locator('[data-chat-chose]', { hasText: `You chose: ${CHOSE}` }),
        'a second press reaches the api, which draws the choice',
      );
      await idle(refused);
      const seen = problems();
      const others = seen.filter(
        (p) =>
          !p.startsWith('request answered 409: POST') &&
          !/^console error: Failed to load resource: the server responded with a status of 409\b/.test(p),
      );
      if (seen.filter((p) => p.startsWith('request answered 409')).length !== 1 || others.length)
        throw new Refused(
          `the page saw its one refusal as the browser reports it (its answer, and the console line Chromium writes for one) and nothing else — it saw:\n    ${seen.join('\n    ')}`,
        );
      if (asked !== 2) throw new Refused(`two presses reach the api twice — it was asked ${asked} times`);
    } finally {
      release();
      await refused.close();
      back();
    }
  },
} satisfies PageSpec;
