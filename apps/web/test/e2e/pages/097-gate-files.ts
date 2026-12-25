import path from 'node:path';
import { fed, isRunAction, passTaken, photograph, themeOf } from '../board.ts';
import { atRest, expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { REGATED, takeBackRegated, writeRegated } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT, store, storedAsks } from '../world.ts';

/** Whether `r` is the POST that answers build's gate. */
const answering = (r: { request: () => { method: () => string }; url: () => string }) =>
  r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, REGATED.id, '/steps/build/approve');

/** What the person says is wrong with the picture they decline. */
const WRONG = 'The rail is cut at the right edge.';

export default {
  /**
   * A gate that asks a yes for each file its branch changed: REGATED is written with two pictures its build changed in a repository of its
   * own. Each is drawn before against after, both read from the api at the gate's two commits. The first is accepted, which shows the
   * second; that one is declined with words, and the press, which waited, then sends the work back. The store holds the ask for build's
   * next try, with the words, the path declined and the file accepted. The run is then taken back, from the runs page.
   */
  name: 'gate-files',
  route: '/runs',
  expect: async (page) => {
    const [first, second] = REGATED.files;
    const goTo = async (to: string) => {
      await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
      await idle(page);
    };
    const gate = page.locator('section[aria-label="The gate of build"]');
    const owed = gate.locator('[data-gate-section="owed"]');
    const answer = owed.locator('[data-file-answer="frame"]');
    const pair = (name: string) =>
      owed.locator('[data-pair-state="compared"]', { has: page.locator(`img[src*="${encodeURIComponent(name)}"]`) });
    try {
      writeRegated(store!, Date.now(), undefined, true);
      fed(REGATED.id, 'filed');
      await goTo(`/runs/${REGATED.id}`);
      await expectVisible(owed.locator('[data-files-left="2"]'), 'the gate says two files are left');
      await expectVisible(pair(first), `${first} is drawn before against after, both read`);
      await settled(page);
      await photograph(gate, path.join(OUT, `gate-files-${await themeOf(page)}.png`));

      await answer.getByText('Accept', { exact: true }).click();
      await expectVisible(pair(second), `accepted, the gate goes on to ${second}`);
      const press = gate.locator('[data-gate-press]');
      if (await press.isEnabled()) throw new Refused('the press waits while a file is left — it was enabled with one left');
      await answer.getByText('Decline', { exact: true }).click();
      await answer.getByRole('textbox', { name: 'What is wrong' }).fill(WRONG);
      const no = answer.getByRole('button', { name: 'Decline', exact: true });
      await atRest(no, 'the words box has unfolded');
      await no.click();
      await expectVisible(owed.locator('[data-files-left="0"]'), 'both answered, none is left');

      const send = gate.getByRole('button', { name: 'Send back', exact: true });
      await expectCount(send, 1, 'one press sends the answers, and it says Send back');
      const [sent] = await Promise.all([page.waitForResponse(answering, { timeout: WAIT_MS }), send.click()]);
      if (sent.status() !== 202) throw new Refused(`the api takes the answers — it answered ${sent.status()}: ${await sent.text()}`);
      const asks = storedAsks(REGATED.id);
      const ask = JSON.parse(asks['retry-build-2'] ?? '{}') as { message?: string; files?: { accepted?: { path: string }[] } };
      if (!ask.message?.includes(WRONG) || !ask.message.includes(second) || ask.files?.accepted?.map((one) => one.path).join() !== first)
        throw new Refused(
          `the store holds the send-back, its words, ${second} declined and ${first} accepted — it holds ${JSON.stringify(asks)}`,
        );
      await goTo('/runs');
    } finally {
      dropStoredAsks(REGATED.id);
      await takeBackRegated(store!, () => passTaken(page));
      fed(REGATED.id, 'gone');
    }
  },
} satisfies PageSpec;
