import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { fed, openFold, photograph, themeOf, isRunAction, openedPart } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { CHANGING, changingRecord, writeChanging } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store, storeRecord, storedAsks, taskJournalDropped } from '../world.ts';

/** Whether `r` is the POST of the approval of the gated step. */
const approving = (r: { request: () => { method: () => string }; url: () => string }) =>
  r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, CHANGING.id, `/steps/${CHANGING.gated}/approve`);

/** The JSON of the approval `name` of the run, or nothing where the store holds none. */
const approvalIn = (name: string) =>
  JSON.parse(storedAsks(CHANGING.id)[name] ?? '{}') as { declined?: Array<{ node: string; name: string }> };

/** The key a change goes by among the rows: its node and its name. */
const keyOf = (name: string) => `${CHANGING.node}/${name}`;

export default {
  /**
   * A gate whose step proposes changes for the card node behind it: each drawn as a row with a checkbox, every one a yes, beside Approve.
   * One unchecked, Approve sends it as declined (`declined: [{ node, name }]`) and the api writes it into the approval; the approval, in
   * its
   * Detail, shows the same rows read only, the declined one said so. A node that has carried out the yeses says what it did — the cards it
   * filed and the one declined at the gate — on the run's page. The count in the press rolls when a row is unchecked.
   * Taken back, and the run with it.
   */
  name: 'gate-changes',
  route: '/runs',
  expect: async (page: Page) => {
    const written = writeChanging(store!);
    const { id, gated, node, cards, declined } = CHANGING;
    try {
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const theme = await themeOf(page);
      await openedPart(page, gated);
      const gate = page.locator(`section[aria-label="The gate of ${gated}"]`);
      const proposed = gate.locator('[data-gate-changes="proposed"]');
      await expectVisible(proposed, `${gated}'s gate draws the changes behind it`);
      await expectCount(proposed.locator('[data-change]'), cards.length, 'a row for each change');
      await expectCount(proposed.getByRole('checkbox', { checked: true }), cards.length, 'each starts as a yes');
      await settled(page);
      await photograph(gate, path.join(OUT, `gate-changes-proposed-${theme}.png`));

      await proposed.locator(`[data-change="${keyOf(declined)}"] label`).click();
      await expectCount(proposed.getByRole('checkbox', { checked: false }), 1, 'one row, unchecked, is a no');
      const approve = gate.getByRole('button', { name: new RegExp(`^Approve and .*\\b${cards.length - 1} `) });
      await expectVisible(approve, 'the press counts the changes left');
      await expectVisible(gate.locator('[data-gate-declined]'), 'and what is declined is named beside it');
      const [approved] = await Promise.all([page.waitForResponse(approving, { timeout: WAIT_MS }), approve.click()]);
      const sent = approved.request().postDataJSON() as { declined?: unknown };
      if (JSON.stringify(sent.declined) !== JSON.stringify([{ node, name: declined }]))
        throw new Refused(`the approval sends the change the person declined and no other — it sent ${JSON.stringify(sent)}`);
      if (approved.status() !== 202)
        throw new Refused(`the api takes the approval with its declines — it answered ${approved.status()}: ${await approved.text()}`);
      const file = approvalIn(`approve-${gated}-1`);
      if (JSON.stringify(file.declined) !== JSON.stringify([{ node, name: declined }]))
        throw new Refused(`the approval holds the decline — it holds ${JSON.stringify(file)}`);

      const part = await openedPart(page, gated);
      await openFold(part, 'detail');
      const past = part.locator(`section[aria-label="The approval of ${gated}"] section[data-gate-changes="approved"]`);
      await expectVisible(past, `read again, ${gated}'s approval shows the changes it left`);
      await expectCount(past.locator('[data-change]:not([data-yes])'), 1, 'the declined one is said so');
      await expectCount(past.locator('input'), 0, 'approved, the rows are read only');
      await settled(page);
      await photograph(past, path.join(OUT, `gate-changes-approved-${theme}.png`));

      storeRecord(id, changingRecord(store!, id, true));
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const done = page.locator('[data-run-at-rest] [data-result-sent]');
      await expectVisible(done, `${node} says what it did`);
      const said = (await done.textContent()) ?? '';
      if (!said.includes('1 declined') || !said.includes(`${cards.length - 1} changed`))
        throw new Refused(`the node says what it filed and what was declined — it says ${JSON.stringify(said)}`);
      await expectVisible(
        done.locator('li', { hasText: `${id}-${node}-${declined}` }).getByText('declined at the gate'),
        'and which card was declined at the gate',
      );
    } finally {
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(id);
      fed(id, 'removed');
    }
    await expectCount(page.locator(`a[href="/runs/${id}"]`), 0, 'taken back and said on the feed: the run is gone from the list');
  },
} satisfies PageSpec;
