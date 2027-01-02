import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, runPath, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { heldRead } from '../held.ts';
import { FAKE, LANDED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT } from '../world.ts';

/** A write sent to the api as the board's own person, answered with the status asked. */
async function writes(page: Page, tail: string, id: string, data: object, status: number) {
  const answered = await page.request.post(new URL(`${await runPath(page, id)}${tail}`, page.url()).href, { data });
  if (answered.status() !== status)
    throw new Refused(`the api takes ${tail} of ${id} — it answered ${answered.status()}: ${await answered.text()}`);
}

/** What the try is told, which its row says again. */
const WORDS = 'Try it once more';

/** A name that wrote nothing. */
const NOBODY = 'nobody-wrote-this';

/** The row the record keeps of the endpoint `name`. */
const rowOf = (page: Page, name: string) => page.locator(`[data-audit-page="loaded"] li[data-audit-endpoint="${name}"]`).first();

export default {
  /**
   * The audit log says what the owner wrote: a try asked of a seeded run's blocked step and a label put on another run are rows, each a
   * sentence that opens on `owner` and links to its run's page (the step's for the try), the try with the words given with it and the
   * command that undoes it to copy, the label with neither. A Who that wrote nothing reads as no writes, once it is read: while its
   * read is held the earlier rows stay under a line, and typing the name asks fewer reads than it has letters. The try is taken back at
   * the end, and its ask file dropped; the record itself stays, which the leftover check lets through.
   */
  name: 'audit',
  route: '/audit',
  expect: async (page) => {
    try {
      await writes(page, `/steps/${FAKE.blocked}/retry`, FAKE.id, { message: WORDS }, 202);
      await writes(page, '/labels', LANDED.id, { labels: ['audit=e2e'] }, 200);
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const retry = rowOf(page, 'runs.retry');
      const label = rowOf(page, 'runs.labels');
      await expectVisible(retry, 'the try is a row');
      await expectTexts(
        retry.locator('[data-audit-said]'),
        [`owner retried ${FAKE.blocked} in ${FAKE.id}`],
        'the try is said as what happened',
      );
      await expectTexts(retry.locator('[data-audit-words]'), [WORDS], 'the words given with the try are in its row');
      await expectCount(
        retry.locator(`[data-audit-said] a[href="/runs/${FAKE.id}/steps/${FAKE.blocked}"]`),
        1,
        "the try's object links to the step's page",
      );
      await expectCount(
        retry.locator(`[data-audit-take-back] [data-copy-text="nemia retry ${FAKE.id} ${FAKE.blocked} --off"]`),
        1,
        "the try's take-back is a command to copy",
      );
      await expectCount(label.locator(`[data-audit-said] a[href="/runs/${LANDED.id}"]`), 1, "the label's object links to its run");
      await expectCount(label.locator('[data-audit-take-back], [data-audit-words]'), 0, 'a label has no take-back and no words');
      await settled(page);
      await photograph(page, path.join(OUT, `audit-list-${await themeOf(page)}.png`));
      const asks: string[] = [];
      const letGo = await heldRead(page, '/api/auditevents', (url) => asks.push(url.searchParams.get('user') ?? ''));
      await page.getByRole('textbox', { name: 'Who' }).pressSequentially(NOBODY);
      await expectVisible(page.locator('[data-audit-page] [data-progress-line]'), 'while another Who is read a line says so');
      await expectVisible(retry, 'and the rows before it stay');
      await expectCount(page.locator('[data-audit-none]'), 0, 'with no writes said of nobody yet');
      letGo();
      await expectVisible(page.locator('[data-audit-none]'), 'a user who wrote nothing reads as no writes');
      if (asks.length >= NOBODY.length)
        throw new Refused(`the name typed is read once it stops: ${asks.length} reads were asked for ${NOBODY.length} letters`);
    } finally {
      await page.request.post(new URL(`${await runPath(page, FAKE.id)}/steps/${FAKE.blocked}/retry`, page.url()).href, {
        data: { off: true },
      });
      await page.request.post(new URL(`${await runPath(page, LANDED.id)}/labels`, page.url()).href, { data: { labels: ['audit-'] } });
      dropStoredAsks(FAKE.id);
    }
  },
} satisfies PageSpec;
