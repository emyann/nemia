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

/** What they say is wrong with the one the gate only shows. */
const WRONG_SHOWN = 'Nobody asked for this page.';

export default {
  /**
   * A gate that asks a yes for each file its branch changed: REGATED is written with two pictures its build changed in a repository of its
   * own. Each is drawn before against after, both read from the api at the gate's two commits. The first is accepted, which shows the
   * second; Open wide shows that pair in the viewer's sheet, at an address of its own, and one Back closes it on the gate with its one
   * file still left: on the run's page, which compares the same pictures under Changed, and in the window its card opens on the runs page
   * with the same run in the side sheet beside it. On the run's page the second is then declined with words, and the press, which waited,
   * then sends the work back, with the picture the gate only shows declined too. The store holds the ask for
   * build's next try, with the words, each path declined and the file accepted. The run is then taken back, from the runs page.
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
    const owed = gate.locator('[data-asked="ChangedFiles"]');
    const answer = owed.locator('[data-file-answer="frame"]');
    const pair = (name: string) =>
      owed.locator('[data-pair-state="compared"]', { has: page.locator(`img[src*="${encodeURIComponent(name)}"]`) });
    const opensWide = async (from: typeof gate) => {
      await from.locator('[data-files-asked]').getByRole('link', { name: 'Open wide' }).click();
      const sheet = page.locator(`[data-viewer-sheet=".gate/build/${second}"]`);
      await expectVisible(sheet.locator(':not([data-ahead]) > [data-pair-state="compared"]'), `${second} is compared in the sheet`);
      const view = new URL(page.url()).searchParams.get('view');
      if (view !== `.gate/build/${second}`) throw new Refused(`the address names the gate's file — it says view=${view}`);
      await page.goBack();
      await expectCount(page.locator('[data-viewer-sheet]'), 0, 'one Back closes the sheet');
      await expectVisible(from.locator('[data-files-left="1"]'), 'the answer not sent is kept: one file is still left');
    };
    const size = page.viewportSize();
    try {
      writeRegated(store!, Date.now(), undefined, true);
      fed(REGATED.id, 'filed');
      await page.setViewportSize({ width: 1720, height: 1000 });
      await goTo(`/runs?bar=run:${REGATED.id}`);
      await expectVisible(page.locator('[data-bar]').first(), 'the run is open in the side sheet');
      await page.locator(`section[data-section="waiting"] article[data-run="${REGATED.id}"] [data-approve="build"]`).click();
      const sheeted = page.locator('[data-approve-modal]');
      await expectVisible(sheeted.locator('[data-files-left="2"]'), 'the window asks for the two files');
      await atRest(sheeted, 'the window has grown');
      await sheeted.locator('[data-file-answer="frame"]').getByText('Accept', { exact: true }).click();
      await expectVisible(sheeted.locator('[data-files-left="1"]'), 'accepted in the window, one is left');
      await opensWide(sheeted);
      if (size) await page.setViewportSize(size);

      await goTo(`/runs/${REGATED.id}`);
      await expectVisible(owed.locator('[data-files-left="2"]'), 'the gate says two files are left');
      await expectVisible(pair(first), `${first} is drawn before against after, both read`);
      await expectVisible(
        page.locator('[data-at-rest="changed"] :not([data-ahead]) > [data-pair-state="compared"]'),
        'under Changed, the first picture is compared too, both sides read from the api at the commits its branch lies between',
      );
      await settled(page);
      await photograph(gate, path.join(OUT, `gate-files-${await themeOf(page)}.png`));

      await answer.getByText('Accept', { exact: true }).click();
      await expectVisible(pair(second), `accepted, the gate goes on to ${second}`);
      await opensWide(gate);
      const press = gate.locator('[data-gate-press]');
      if (await press.isEnabled()) throw new Refused('the press waits while a file is left — it was enabled with one left');
      await answer.getByText('Decline', { exact: true }).click();
      await answer.getByRole('textbox', { name: 'What is wrong' }).fill(WRONG);
      const no = answer.getByRole('button', { name: 'Decline', exact: true });
      await atRest(no, 'the words box has unfolded');
      await no.click();
      await expectVisible(owed.locator('[data-files-left="0"]'), 'both answered, none is left');

      const shown = gate.locator('[data-unasked]');
      await expectVisible(
        shown.locator(`img[src*="${encodeURIComponent(REGATED.shown)}"]`).first(),
        'the picture added is shown as unaccepted',
      );
      await shown.getByRole('button', { name: `Decline ${REGATED.shown}` }).click();
      await shown.getByRole('textbox', { name: 'What is wrong' }).fill(WRONG_SHOWN);
      const noToShown = shown.getByRole('button', { name: 'Decline', exact: true });
      await atRest(noToShown, 'the words box has unfolded');
      await noToShown.click();
      await expectVisible(shown.getByText(WRONG_SHOWN), 'its words are kept until the press');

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
      if (!ask.message.includes(WRONG_SHOWN) || !ask.message.includes(REGATED.shown))
        throw new Refused(`the send-back holds the no to ${REGATED.shown} and its words — it holds ${JSON.stringify(asks)}`);
      await goTo('/runs');
    } finally {
      if (size) await page.setViewportSize(size);
      dropStoredAsks(REGATED.id);
      await takeBackRegated(store!, () => passTaken(page));
      fed(REGATED.id, 'gone');
    }
  },
} satisfies PageSpec;
