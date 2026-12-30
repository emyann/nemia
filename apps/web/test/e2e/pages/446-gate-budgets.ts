import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { askedAt, fed, photograph, themeOf, isRunAction, openedPart, readOn } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { budgetWord, dollars } from 'ui/facts/money';
import { BUDGETING, writeBudgeting } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store, storedAsks, taskJournalDropped } from '../world.ts';

/** Whether `r` is the POST of the approval of the gated step. */
const approving = (r: { request: () => { method: () => string }; url: () => string }) =>
  r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, BUDGETING.id, `/steps/${BUDGETING.gated}/approve`);

/** The JSON of BUDGETING's approval `name`, or nothing where the store holds none. */
const approvalIn = (name: string) => JSON.parse(storedAsks(BUDGETING.id)[name] ?? '{}') as { budgets?: Record<string, number> };

/**
 * The run whose caps' bound stays under the cost line it was started under: its gate draws its budgets and the run's line, and says
 * nothing of the cost line.
 */
async function expectUnderTheLine(page: Page) {
  const { underId, gated } = BUDGETING;
  await page.goto(new URL(`/runs/${underId}`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
  await openedPart(page, gated);
  const proposed = (await askedAt(page, 'Budgets')).locator('[data-asked="Budgets"]');
  await expectVisible(
    proposed.locator('[data-still-to-spend]'),
    `under its line of $${BUDGETING.line.under}, ${gated}'s gate draws the run's line`,
  );
  await expectCount(proposed.locator('[data-past-line]'), 0, 'and says nothing of a cost line its caps do not pass');
}

/** The rows of `budgets`, the one above its step's own budget saying so and the other not. */
async function expectRows(budgets: Locator, usd: { above: string; under: string }, when: string) {
  const { above, under } = BUDGETING;
  await expectCount(budgets.locator('[data-budget]'), 2, `${when}: a row for each step the gate budgets`);
  const high = budgets.locator(`[data-budget="${above.step}"]`);
  const low = budgets.locator(`[data-budget="${under.step}"]`);
  await expectVisible(
    high.locator('[data-above-words]', { hasText: `above the workflow's ${budgetWord(above.budget)}` }),
    `${when}: ${above.step}'s ${usd.above} is said above the workflow's own $${above.budget}, never applied silently`,
  );
  await expectCount(low.locator('[data-above-words]'), 0, `${when}: ${under.step}'s ${usd.under} is under it, and says nothing above`);
}

export default {
  /**
   * A gate whose step proposes the budgets of the steps after it as data: a row a step — its bar, its cap in a field, `above
   * the workflow's $40` where it is above it — and a line of the most the run can still spend, which follows the cap typed.
   * Review's amount changed from $8 to $6 in the closeout's own Budgets, the gate's field holds it, and Approve sends that change
   * alone (`budgets: [{ step: 'review', usd: 6 }]`); the api writes the caps into the approval, and the step, read again, shows the caps
   * its approval set (`gate.budgets.from === 'approved'`), implement's $60 still said above. The run was started under a cost line of
   * $20, which the most it may cost under the proposal passes: under the run's line, the gate says so in the api's words; a second run,
   * under a line of $500, says nothing of it. Taken back, and the runs with it.
   */
  name: 'gate-budgets',
  route: '/runs',
  expect: async (page) => {
    const pastRun = writeBudgeting(store!, { costLine: BUDGETING.line.past });
    const underRun = writeBudgeting(store!, { id: BUDGETING.underId, costLine: BUDGETING.line.under });
    const written = { files: [...pastRun.files, ...underRun.files], tasks: [...pastRun.tasks, ...underRun.tasks] };
    const { id, gated, above, under, underId, line } = BUDGETING;
    try {
      await expectUnderTheLine(page);
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const theme = await themeOf(page);
      const part = await openedPart(page, gated);
      const gate = page.locator(`section[aria-label="The gate of ${gated}"]`);
      const proposed = (await askedAt(page, 'Budgets')).locator('[data-asked="Budgets"]');
      await expectVisible(proposed, `${gated}'s gate draws the budgets it proposes`);
      await expectRows(proposed, { above: `$${above.usd}`, under: `$${under.usd}` }, 'proposed');
      await expectVisible(
        proposed.locator('[data-still-to-spend]'),
        'and under them the most the run can still spend, and what it has spent',
      );
      const past = proposed.locator('[data-still-to-spend] + [data-past-line]');
      await expectVisible(
        past,
        `the most the run may cost under the proposal passes the cost line of $${line.past} it was started under, said under the run's line`,
      );
      const said = (await past.textContent()) ?? '';
      for (const named of [dollars(line.past), BUDGETING.factory, BUDGETING.workflow])
        if (!said.includes(named))
          throw new Refused(`the gate's sentence names the line, its factory and its workflow: ${named} — it says ${JSON.stringify(said)}`);
      const fieldIn = (drawn: Locator, step: string) => drawn.getByRole('textbox', { name: `The budget of ${step}, in dollars` });
      const field = (step: string) => fieldIn(proposed, step);
      for (const one of [above, under])
        if ((await field(one.step).inputValue()) !== dollars(one.usd))
          throw new Refused(`${one.step}'s field holds the proposal, ${dollars(one.usd)} — it holds ${await field(one.step).inputValue()}`);
      await settled(page);
      await photograph(page, path.join(OUT, `gate-budgets-proposed-${theme}.png`));

      const before = await proposed.locator('[data-still-to-spend]').textContent();
      await readOn(part, 'budgets', async (closeout) => {
        await fieldIn(closeout, under.step).fill(String(under.given));
        if ((await closeout.locator('[data-still-to-spend]').textContent()) === before)
          throw new Refused(`the most still to spend follows the cap as it is typed — it still says ${before}`);
      });
      await askedAt(page, 'Budgets');
      if ((await field(under.step).inputValue()) !== dollars(under.given))
        throw new Refused(
          `the gate holds the amount typed in the closeout, ${dollars(under.given)} — it holds ${await field(under.step).inputValue()}`,
        );
      if ((await proposed.locator('[data-still-to-spend]').textContent()) === before)
        throw new Refused(`the gate's most still to spend follows the amount typed in the closeout — it still says ${before}`);
      const approve = gate.getByRole('button', { name: 'Approve', exact: true });
      const [approved] = await Promise.all([page.waitForResponse(approving, { timeout: WAIT_MS }), approve.click()]);
      const sent = approved.request().postDataJSON() as { budgets?: unknown };
      if (JSON.stringify(sent.budgets) !== JSON.stringify([{ step: under.step, usd: under.given }]))
        throw new Refused(`the approval sends the budget the person changed and no other — it sent ${JSON.stringify(sent)}`);
      if (approved.status() !== 202)
        throw new Refused(`the api takes the approval with its budgets — it answered ${approved.status()}: ${await approved.text()}`);
      const file = approvalIn(`approve-${gated}-1`);
      if (file.budgets?.[above.step] !== above.usd || file.budgets[under.step] !== under.given || Object.keys(file.budgets).length !== 2)
        throw new Refused(`the approval holds the proposal's caps with the person's over them — it holds ${JSON.stringify(file)}`);

      const caps = (await openedPart(page, gated)).locator(
        `section[aria-label="The approval of ${gated}"] section[data-gate-budgets="approved"]`,
      );
      await expectVisible(caps, `read again, ${gated}'s approval shows the caps it set`);
      await expectRows(caps, { above: `$${above.usd}`, under: `$${under.given}` }, 'approved');
      await caps.getByRole('button', { name: 'Why these caps' }).click();
      await expectVisible(caps.locator('[data-why]', { hasText: above.why }), 'approved: and why the step proposed it, a press away');
      await expectCount(caps.locator('[data-budget] [role="meter"]'), 2, 'approved: each cap on its bar, as at the open gate');
      await expectVisible(caps.locator('[data-said]'), "approved: the run's line, what it spent and the most it may cost under these caps");
      await expectVisible(
        caps.locator(`[data-budget="${under.step}"] [data-amount]`, { hasText: `$${under.given.toFixed(2)}` }),
        `${under.step}'s cap is the amount the person gave`,
      );
      await expectVisible(
        caps.locator(`[data-budget="${above.step}"] [data-amount]`, { hasText: `$${above.usd.toFixed(2)}` }),
        `${above.step}'s is the proposal`,
      );
      await expectCount(caps.locator('input'), 0, 'approved, the caps are read only');
      await settled(page);
      await photograph(caps, path.join(OUT, `gate-budgets-approved-${theme}.png`));
    } finally {
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(BUDGETING.id);
      dropStoredRun(BUDGETING.underId);
      fed(id, 'removed');
      fed(underId, 'removed');
    }
    await expectCount(page.locator(`a[href="/runs/${id}"]`), 0, 'taken back and said on the feed: the run is gone from the list');
    await expectCount(page.locator(`a[href="/runs/${underId}"]`), 0, 'and the run under its line with it');
  },
} satisfies PageSpec;
