import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { askedAt, fed, isRunAction, openedPart, photograph, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { AROUND_THE_GATE, aroundRecord, HELD, writeAround } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredMarker, dropStoredRun, OUT, store, storedAsks, storedMarker, storeRecord, taskJournalDropped } from '../world.ts';

const { id, gated, node, wait, toDo, cards, declined } = AROUND_THE_GATE;

/** Whether `r` answers the `method` of the gated step's `tail`. */
const answering = (method: string, tail: string) => (r: { request: () => { method: () => string }; url: () => string }) =>
  r.request().method() === method && isRunAction(new URL(r.url()).pathname, id, `/steps/${gated}/${tail}`);

/** Opens the run's page and reads the part of its gated step. */
const partRead = async (page: Page) => {
  await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
  return openedPart(page, gated);
};

/** Approves the gate with one card unticked and everything it asks still open, and refuses unless the store holds what that means. */
async function approveHolding(page: Page) {
  const gate = page.locator(`section[aria-label="The gate of ${gated}"]`);
  await expectVisible(gate.locator(`[data-ask="${wait.name}"][data-ask-stands="waits"]`), 'the gate says the wait, still open');
  await expectVisible(gate.getByRole('link', { name: HELD.title }), 'and links the run it waits for by its title');
  const asked = await askedAt(page, 'To do');
  await expectVisible(asked.locator(`[data-ask="${toDo.name}"][data-ask-stands="toDo"]`), 'and the thing to do, still open');
  await asked.locator(`[data-change="${node}/${declined}"] label`).click();
  await settled(page);
  await photograph(page, path.join(OUT, `gate-asks-open-${await themeOf(page)}.png`));
  const approve = gate.getByRole('button', { name: /^Approve, file .*1 card and hold$/ });
  const [approved] = await Promise.all([page.waitForResponse(answering('POST', 'approve'), { timeout: WAIT_MS }), approve.click()]);
  if (approved.status() !== 202)
    throw new Refused(`the api takes the approval with everything open — it answered ${approved.status()}: ${await approved.text()}`);
  const approval = JSON.parse(storedAsks(id)[`approve-${gated}-1`] ?? '{}') as { declined?: unknown };
  if (JSON.stringify(approval.declined) !== JSON.stringify([{ node, name: declined }]))
    throw new Refused(`the approval names the card left unticked — it holds ${JSON.stringify(approval)}`);
  const hold = JSON.parse(storedMarker(id, 'hold') ?? '{}') as { until?: string[] };
  if (JSON.stringify(hold.until) !== JSON.stringify([HELD.id]))
    throw new Refused(`the approval holds the run until the run it waits for — the hold is ${JSON.stringify(hold)}`);
}

export default {
  /**
   * A step that asks more than its approval, through the real api: the runs list's line gives the counts; approved with its wait open, a
   * thing still to do and one card of two unticked, the run is held until the run waited for; with the record a pass then leaves, the
   * run's page says it is held, which card was filed and which declined; and the step's part keeps the open wait and the thing to do,
   * which is ticked there. The run is taken back whole.
   */
  name: 'gate-asks',
  route: '/runs',
  expect: async (page: Page) => {
    const written = writeAround(store!);
    try {
      fed(id, gated, 'awaiting approval');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectTexts(
        page.locator(`article[data-run="${id}"] [data-now-words]`),
        [`approve ${gated} · 1 wait, 1 to do, ${cards.length} to file`],
        "the run's line in the list gives the counts",
      );
      await partRead(page);
      await approveHolding(page);

      storeRecord(id, aroundRecord(store!, true));
      const part = await partRead(page);
      const approval = part.locator(`section[aria-label="The approval of ${gated}"]`);
      await expectVisible(approval.locator(`[data-ask="${wait.name}"][data-ask-stands="waits"]`), 'approved, the wait is still said');
      await expectVisible(approval.locator(`[data-change="${node}/${declined}"]`, { hasText: 'declined' }), 'the card left reads declined');
      const thing = approval.locator(`[data-ask="${toDo.name}"]`);
      const [ticked] = await Promise.all([
        page.waitForResponse(answering('PUT', `conditions/${toDo.name}`), { timeout: WAIT_MS }),
        thing.locator('label').click(),
      ]);
      if (!ticked.ok()) throw new Refused(`the api takes the tick — it answered ${ticked.status()}: ${await ticked.text()}`);
      await expectVisible(
        thing.locator('[data-ask-done]', { hasText: /^Done by owner/ }),
        'ticked after the approval: who did it, and when',
      );
      await settled(page);
      await photograph(approval, path.join(OUT, `gate-asks-approved-${await themeOf(page)}.png`));

      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const held = page.locator('section[aria-label="Held"]');
      await expectVisible(held.locator(`a[href="/runs/${HELD.id}"]`).first(), "the run's page says it is held, and until which run");
      const sent = page.locator('[data-result-sent]');
      await expectVisible(sent.locator('li', { hasText: `${id}-${node}-${cards[0].name}` }), 'the card ticked is filed');
      await expectVisible(
        sent.locator('li', { hasText: declined }).getByText('declined at the gate'),
        'and the other declined at the gate',
      );
    } finally {
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      dropStoredMarker(id, 'hold');
      dropStoredMarker(id, 'unheld');
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(id);
      fed(id, 'removed');
    }
    await expectCount(page.locator(`a[href="/runs/${id}"]`), 0, 'taken back and said on the feed: the run is gone from the list');
  },
} satisfies PageSpec;
