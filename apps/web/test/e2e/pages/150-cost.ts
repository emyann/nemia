import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { openFold, partOf, photograph, themeOf, stepBar, isRunAction, openedPart, backToRun } from '../board.ts';
import { expectCount, expectInside, expectUncut, expectVisible, idle, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { COSTLY } from '../seed.ts';
import { dollars } from '../../../src/lib/money.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT, storedAsks } from '../world.ts';

/**
 * The run's header says what the run took beside what it cost, each a tile: its clock — at work, since it waits on you — with its start
 * and the wall time on hover; its tokens with their split, in full, are in the Tokens receipt; photographed, and at the phone's width,
 * where the header wraps and cuts nothing.
 */
async function tookInTheHeader(page: Page) {
  const header = page.locator('header[data-run-header]');
  await expectVisible(
    header.locator('[data-run-took][title^="At work "][title*="from start to now"] [data-stat-tile="took"]', { hasText: COSTLY.took }),
    "the run's header says how long it has been at work, not what it took: it waits on you; its start and the wall time on hover",
  );
  const tokens = await openFold(page.locator('section[aria-label="Receipts"]'), 'tokens');
  await expectVisible(
    tokens.locator('[data-run-tokens]', { hasText: `${COSTLY.tokens.said} (${COSTLY.tokens.split})` }),
    `and the Tokens receipt says the tokens its sessions used, with their split (${COSTLY.tokens.said} (${COSTLY.tokens.split}))`,
  );
  const size = page.viewportSize();
  for (const width of [size?.width ?? 1280, 390]) {
    await page.setViewportSize({ width, height: size?.height ?? 844 });
    await expectUncut(
      page.locator('header[data-run-header] [data-run-took], header[data-run-header] [data-run-cost], [data-run-tokens]'),
      `each figure read whole, ${width} wide`,
    );
    await photograph(header, path.join(OUT, `cost-header-took${width === 390 ? '-phone' : ''}-${await themeOf(page)}.png`));
  }
  if (size) await page.setViewportSize(size);
}

export default {
  /**
   * What a run cost, and steps held on their budget: the run's cost in its header and what its sessions read in its Tokens receipt, a cost
   * column on the timeline, a step's cost of its cap on its node and in the inspector, red past it, and the raises each step's part offers.
   * In a page of its own, a raise not above what was spent is refused in the package's words, and nothing is written. The page ends with
   * tokens' Detail open for the photograph, and each page after it reads the store as seeded.
   */
  name: 'cost',
  route: `/runs/${COSTLY.id}`,
  expect: async (page) => {
    const { over, held, asks: askingStep } = COSTLY;
    await expectCount(
      page.getByText(/no longer reads as a workflow|has changed since this run started/),
      0,
      'no warning about the workflow folder: it reads as the budgets the run froze',
    );
    await expectVisible(
      page.locator('header[data-run-header] [data-run-cost] [data-stat-tile="cost"]', { hasText: COSTLY.cost }),
      `the run's header says what it cost (${COSTLY.cost})`,
    );
    await tookInTheHeader(page);
    const runRead = page.locator('section[aria-label="Receipts"] [data-fold="tokens"] [data-run-read]');
    await expectVisible(
      runRead.locator('.font-mono', { hasText: COSTLY.read.run }),
      `and what its sessions read, by price, in the classes every one of them measured (${COSTLY.read.run})`,
    );
    await expectVisible(
      runRead.locator('[data-rebuilt="1"]', { hasText: COSTLY.read.rebuilt }),
      'and that a resumed session rebuilt its cache, in words that say so',
    );
    await expectCount(runRead.locator('[data-peak]'), 0, "no peak on the run's: review's Codex sessions measured none");
    const palette = await openFold(await openedPart(page, COSTLY.asks.step), 'detail');
    await expectVisible(
      palette.locator('dd [data-read]', { hasText: COSTLY.read.palette.counts }),
      `${COSTLY.asks.step}'s part's Detail says what its session read (${COSTLY.read.palette.counts})`,
    );
    await expectVisible(
      palette.locator('[data-peak="large"]', { hasText: COSTLY.read.palette.peak }),
      `and marks its peak, past 200k with no cap`,
    );
    await backToRun(page);
    const asksOfYou = page.locator('section[aria-label="Asks of you"]');
    for (const name of COSTLY.steps)
      await expectVisible(
        asksOfYou.locator(`li[data-step="${name}"] a[data-ask-link="${name}"]`).first(),
        `the asks of you say ${name}, past a budget or held on one, waits on you, linked to its part`,
      );
    await expectVisible(
      asksOfYou.locator(`[data-ask="needs"][data-step="${askingStep.step}"]`, {
        hasText: `${askingStep.step} asks: ${askingStep.needs}`,
      }),
      `the asks say what ${askingStep.step}, signed off blocked past its budget, asks`,
    );

    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    const node = (name: string) => graph.locator(`.react-flow__node[data-id="${name}"]`);
    await expectCount(
      graph.locator('.react-flow__node'),
      COSTLY.steps.length,
      `the run's graph has a node per step (${COSTLY.steps.join(', ')})`,
    );
    for (const [name, status] of [
      [over.step, over.status],
      [held.step, held.status],
      [held.target, held.targetStatus],
      [askingStep.step, askingStep.status],
    ] as const) {
      await expectVisible(
        node(name).locator('[data-state="over-budget"]', { hasText: 'waiting' }),
        `${name}'s chip on the graph, ${status}, says waits on you, as a wait on a person`,
      );
      await expectVisible(node(name).getByText('human gate'), `${name}, past a budget, is drawn as a human gate`);
    }
    await expectVisible(
      node(over.step).locator('[data-cost="over"]', { hasText: over.of }),
      `${over.step}'s node says what its tries cost of its cap (${over.of}), red past it`,
    );
    await expectVisible(
      node(held.target).locator('[data-cost="over"]', { hasText: '$2.10 of $2' }),
      `${held.target}'s node says what its rounds cost of its cap`,
    );
    await expectVisible(
      node(askingStep.step).locator('[data-cost="over"]', { hasText: askingStep.of }),
      `${askingStep.step}'s node says what its session cost of its cap (${askingStep.of})`,
    );
    await expectCount(
      node(held.step).locator('[data-cost]'),
      0,
      `${held.step}, with no cap and no session priced, has no cost row: not $0`,
    );

    const timeline = (await openFold(page.locator('section[aria-label="Receipts"]'), 'timeline')).locator('section[aria-label="Timeline"]');
    const cellsSay = async (cells: Locator, want: readonly string[], assertion: string) => {
      await expectCount(cells, want.length, assertion);
      const said = await cells.allTextContents();
      if (JSON.stringify(said) !== JSON.stringify(want)) throw new Refused(`${assertion} — it says ${JSON.stringify(said)}`);
    };
    for (const [name, costs] of Object.entries(COSTLY.sessions)) {
      await cellsSay(
        timeline.locator(`tr[data-step="${name}"][data-task="session"] [data-cell="cost"]`),
        costs,
        `the timeline says what each of ${name}'s sessions cost, not measured for a Codex session nobody priced (${costs.join(', ')})`,
      );
    }
    await cellsSay(
      timeline.locator(`tr[data-step="${over.step}"][data-task="check"] [data-cell="cost"]`),
      ['', ''],
      `${over.step}'s checks cost nothing, and say nothing`,
    );
    await cellsSay(
      timeline.locator('tfoot tr[data-total^="round-"] [data-cell="cost"]'),
      COSTLY.rounds,
      `each round of ${held.step}'s loop says what its sessions cost (${COSTLY.rounds.join(', ')})`,
    );
    await cellsSay(
      timeline.locator('tfoot tr[data-total="run"] [data-cell="cost"]'),
      [COSTLY.cost],
      `the run's total says what it cost (${COSTLY.cost})`,
    );

    const decide = (await openFold(page.locator('[data-asks]'), 'decide')).locator('section[aria-label="Decide"]');
    await expectVisible(
      decide.locator('[data-over-budget]', {
        hasText:
          'OVER BUDGET, waiting on you: implement ($2.10 of $2), palette ($1.50 of $1), review (held: its round would file implement again',
      }),
      "the Decide section says why each step past its budget is held, in wf decide's words",
    );
    await expectVisible(
      decide.locator('section[aria-label="Used"] dd', { hasText: 'run $7.85 measured · 2 sessions not measured' }),
      "and what every try of the run cost, in wf decide's words",
    );
    const raiseRow = async (p: Page, name: string) =>
      (await openedPart(p, name)).locator(`[data-part-asks] [data-offer="raise"][data-step="${name}"]`);
    const amountOf = (row: Locator, name: string) =>
      row.getByRole('textbox', { name: new RegExp(`^The cap to raise ${name} to, in dollars`) });
    for (const [name, startsAt, button] of [
      [over.step, over.startsAt, 'Raise budget'],
      [held.step, held.startsAt, 'Raise budget'],
      [askingStep.step, askingStep.startsAt, 'Raise and answer'],
    ] as const) {
      const row = await raiseRow(page, name);
      await expectVisible(amountOf(row, name), `a box for the cap to raise ${name} to`);
      const value = await amountOf(row, name).inputValue();
      if (value !== startsAt)
        throw new Refused(
          `the box for ${name}'s cap starts at the first whole dollar above what was spent, ${startsAt} — it starts at ${value}`,
        );
      await expectVisible(row.getByRole('button', { name: button }), `${name}'s row offers ${button}`);
    }
    await expectVisible(
      (await raiseRow(page, over.step)).getByRole('radio', { name: /^a new session/ }),
      `a new session as an option to continuing ${over.step}'s`,
    );
    await expectVisible(
      (await raiseRow(page, over.step)).getByRole('radio', { name: /^its check again/ }),
      `its check again as an option for ${over.step}, whose check refused, which needs no raise`,
    );
    await expectVisible(
      (await raiseRow(page, over.step)).getByRole('textbox', { name: `What to tell ${over.step}, if anything` }),
      `a box for anything to tell ${over.step}`,
    );
    const answering = await raiseRow(page, askingStep.step);
    await expectVisible(
      answering.locator('[data-asks]', { hasText: `asks: ${askingStep.needs}` }),
      `${askingStep.step}'s row says what it asks`,
    );
    const answerBox = answering.getByRole('textbox', { name: `Your answer to ${askingStep.step}` });
    await expectVisible(answerBox, `an answer box for ${askingStep.step}, which asks, beside its raise`);
    const raiseAndAnswer = answering.getByRole('button', { name: 'Raise and answer' });
    if (await raiseAndAnswer.isEnabled())
      throw new Refused(`Raise and answer is disabled while there is no answer — it was enabled with none`);
    await answerBox.fill('Warm ones.');
    if (!(await raiseAndAnswer.isEnabled()))
      throw new Refused('Raise and answer is enabled once an answer is written — it stayed disabled');
    await answerBox.fill('');
    await expectCount((await raiseRow(page, held.step)).getByRole('radio'), 0, 'a round has no mode to choose');
    await expectCount(
      (await openedPart(page, held.target)).locator('[data-part-asks] [data-offer]'),
      0,
      `${held.target} has no row of its own: it goes again with ${held.step}'s round`,
    );
    await backToRun(page);
    await openFold(page.locator('[data-asks]'), 'decide');
    await expectVisible(
      decide.locator('[data-command="once more"] code', { hasText: `nemia retry ${COSTLY.id} ${over.step} --budget <amount>` }),
      'once more: the try with its cap raised, as a line',
    );
    await expectVisible(
      decide.locator('[data-command="once more"] code', { hasText: `nemia retry ${COSTLY.id} ${held.step} --round --budget <amount>` }),
      'once more: the round with its cap raised, as a line',
    );

    const retried = (r: { request: () => { method: () => string }; url: () => string }) =>
      r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, COSTLY.id, `/steps/${over.step}/retry`);
    const refused = await page.context().newPage();
    try {
      const { problems } = watch(refused);
      await refused.goto(page.url(), { waitUntil: 'load' });
      await idle(refused);
      const row = await raiseRow(refused, over.step);
      const box = amountOf(row, over.step);
      await expectVisible(box, `the box for ${over.step}'s cap, on a page of its own`);
      await box.fill(String(COSTLY.refused));
      const [answered] = await Promise.all([
        refused.waitForResponse(retried, { timeout: WAIT_MS }),
        row.getByRole('button', { name: 'Raise budget' }).click(),
      ]);
      const sent = answered.request().postDataJSON() as { mode?: unknown; budget?: unknown } | null;
      if (sent?.mode !== 'continue' || sent.budget !== COSTLY.refused) {
        throw new Refused(
          `the raise is sent as wf retry --budget ${COSTLY.refused} sends it, a nudge with the amount as a number — the board sent ${JSON.stringify(sent)}`,
        );
      }
      const { message: error } = (await answered.json()) as { message?: string };
      const sentence = `--budget ${COSTLY.refused} is not above $4.25, what ${over.step}'s tries have cost: a try under it would read over budget again as soon as it ended.`;
      if (answered.status() !== 409 || !error?.startsWith(sentence)) {
        throw new Refused(
          `the package refuses a raise not above what ${over.step}'s tries cost — the api answered ${answered.status()}: ${JSON.stringify(error)}`,
        );
      }
      await expectVisible(row.locator('[data-refused]'), 'the refusal is shown beside the box, not swallowed');
      const shown = await row.locator('[data-refused] p.font-mono').textContent();
      if (shown !== error)
        throw new Refused(
          `the refusal beside the box is the package's sentence, verbatim — it shows ${JSON.stringify(shown)}, and the api said ${JSON.stringify(error)}`,
        );
      if ((await box.inputValue()) !== dollars(COSTLY.refused))
        throw new Refused('the amount stays in the box after a refusal, to raise again');
      if (Object.keys(storedAsks(COSTLY.id)).length > 0)
        throw new Refused(`nothing is written on a refusal — the run's asks hold ${Object.keys(storedAsks(COSTLY.id)).join(', ')}`);
      await settled(refused);
      await photograph(refused, path.join(OUT, `cost-refused-${await themeOf(refused)}.png`), { fullPage: true });
      await idle(refused);
      const expected = `request answered 409: POST ${answered.url()}`;
      const seen = problems();
      const others = seen.filter(
        (p) => p !== expected && !/^console error: Failed to load resource: the server responded with a status of 409\b/.test(p),
      );
      if (!seen.includes(expected) || others.length)
        throw new Refused(
          `the refused page saw its one refusal, its answer and the line Chromium writes to the console for one, and nothing else — it saw:\n    ${seen.join('\n    ')}`,
        );
    } finally {
      await refused.close();
      dropStoredAsks(COSTLY.id);
    }

    await node(over.step).click();
    const bar = stepBar(page, COSTLY.id, over.step);
    await expectVisible(bar.locator('[data-step-tag]', { hasText: /^waiting$/i }), `the bar's word, waits on you, for ${over.status}`);
    const inspector = await openedPart(page, over.step);
    await openFold(inspector, 'detail');
    await expectVisible(
      inspector.locator('[data-spent="over"]', { hasText: over.of }),
      `the inspector's Detail says what ${over.step}'s tries cost of its cap (${over.of}), red past it`,
    );
    await expectVisible(
      inspector.locator('[data-peak="cap"]', { hasText: COSTLY.read.tokens.peak }),
      `the inspector marks ${over.step}'s peak at its context: 200k cap (${COSTLY.read.tokens.peak})`,
    );
    await expectVisible(
      inspector.locator('[data-rebuilt="1"]', { hasText: COSTLY.read.rebuilt }),
      `and says its resumed session rebuilt its cache`,
    );
    await backToRun(page);
    await node(over.step).click();
    await settled(page);
    await expectInside(
      graph.locator('.react-flow__node'),
      graph.locator('.react-flow'),
      'every step is on the canvas beside the open inspector',
    );
  },
} satisfies PageSpec;
