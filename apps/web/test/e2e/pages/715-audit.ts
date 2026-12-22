import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, runPath, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { FAKE, LANDED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT } from '../world.ts';

/** A write sent to the api as the board's own person, answered with the status asked. */
async function writes(page: Page, tail: string, id: string, data: object, status: number) {
  const answered = await page.request.post(new URL(`${await runPath(page, id)}${tail}`, page.url()).href, { data });
  if (answered.status() !== status)
    throw new Refused(`the api takes ${tail} of ${id} — it answered ${answered.status()}: ${await answered.text()}`);
}

/** The row the record keeps of the endpoint `name`. */
const rowOf = (page: Page, name: string) => page.locator(`[data-audit-page="loaded"] li[data-audit-endpoint="${name}"]`).first();

export default {
  /**
   * The audit log lists what the owner wrote: a try asked of a seeded run's blocked step and a label put on another run are rows, each
   * made by `owner`, each object a link to its run's page (the step's for the try), the try said as a verb with the words given with
   * it and the command that undoes it, the label with nothing to undo. A Who that wrote nothing reads as no writes. The try is taken
   * back at the end, and its ask file dropped; the record itself stays, which the leftover check lets through.
   */
  name: 'audit',
  route: '/audit',
  expect: async (page) => {
    try {
      await writes(page, `/steps/${FAKE.blocked}/retry`, FAKE.id, { message: 'Try it once more' }, 202);
      await writes(page, '/labels', LANDED.id, { labels: ['audit=e2e'] }, 200);
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const retry = rowOf(page, 'runs.retry');
      const label = rowOf(page, 'runs.labels');
      await expectVisible(retry, 'the try is a row');
      await expectTexts(retry.locator('[data-audit-who]'), ['owner, on e2e-board'], 'the try was made by the owner');
      await expectCount(
        retry.locator(`[data-audit-object] a[href="/runs/${FAKE.id}/steps/${FAKE.blocked}"]`),
        1,
        "the try's object links to the step's page",
      );
      await expectTexts(retry.locator('[data-audit-what]'), ['retried'], 'the try is said as a verb');
      await expectTexts(retry.locator('[data-audit-said]'), ['Try it once more'], 'the try quotes the words given with it');
      await expectCount(
        retry.locator(`[data-audit-undo] [data-copy-id="nemia retry ${FAKE.id} ${FAKE.blocked} --off"]`),
        1,
        "the try's undo is a command to copy",
      );
      await expectCount(label.locator(`[data-audit-object] a[href="/runs/${LANDED.id}"]`), 1, "the label's object links to its run");
      await expectCount(label.locator('[data-audit-undo]'), 0, 'a label has nothing to undo, and the row offers nothing');
      await settled(page);
      await photograph(page, path.join(OUT, `audit-list-${await themeOf(page)}.png`));
      await page.getByRole('textbox', { name: 'Who' }).fill('nobody-wrote-this');
      await expectVisible(page.locator('[data-audit-none]'), 'a user who wrote nothing reads as no writes');
    } finally {
      await page.request.post(new URL(`${await runPath(page, FAKE.id)}/steps/${FAKE.blocked}/retry`, page.url()).href, {
        data: { off: true },
      });
      await page.request.post(new URL(`${await runPath(page, LANDED.id)}/labels`, page.url()).href, { data: { labels: ['audit-'] } });
      dropStoredAsks(FAKE.id);
    }
  },
} satisfies PageSpec;
