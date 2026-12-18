import { openFold, partOf, readCloseout, stepBar, openedPart, closeReceipt, openReceipt } from '../board.ts';
import { expectCount, expectVisible, settled } from '../checks.ts';
import { LOOPING } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

export default {
  /**
   * A run whose review loop is out of rounds, waiting on you. Its record names a repository that is not on this machine, so the Decide
   * section is not drawn while a step asks, and the page renders. The graph the run froze: implement → review, the edge back
   * under the row saying its round, and review waiting on you in the one frame that asks. Each step's note is on hover on the canvas and under its chip on the run's page,
   * read before a click opens the inspector, which has a heading of its own. The timeline (a receipt) has a row a try and a total a round;
   * implement's try picker lists its three tries by round, the current one picked, and try 2 picked shows round 2's closeout in its
   * Said and Gave and names its own task in its Detail, the address keeping the choice.
   */
  name: 'loop',
  route: `/runs/${LOOPING.id}`,
  expect: async (page) => {
    await expectCount(
      page.getByText(/no longer reads as a workflow|has changed since this run started/),
      0,
      'no warning about the workflow folder: it reads as the loop the run froze, with nothing drifted and nothing unread',
    );
    await expectVisible(
      page.locator(`[data-run-ask][data-step="${LOOPING.exhausted}"]`),
      `the run's page says ${LOOPING.exhausted} is waiting on you, in the one frame that asks`,
    );
    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    await expectCount(
      graph.locator('[data-step]'),
      LOOPING.steps.length,
      `the loop's graph has a node per step (${LOOPING.steps.join(', ')})`,
    );
    await expectVisible(
      graph.locator('[data-loop-label]', { hasText: LOOPING.round }),
      `the edge back from ${LOOPING.exhausted} to ${LOOPING.target} says the round the loop is on (${LOOPING.round})`,
    );
    for (const name of LOOPING.steps) {
      const detail = await openFold(await openedPart(page, name), 'detail');
      await expectVisible(
        detail.locator('[data-note]', { hasText: LOOPING.notes[name] }),
        `the run's page shows ${name}'s note in its part's Detail, where there is room (${LOOPING.notes[name]})`,
      );
    }
    const timeline = (await openReceipt(page, 'timeline')).locator('section[aria-label="Timeline"]');
    for (const name of LOOPING.steps) {
      await expectCount(
        timeline.locator(`tr[data-step="${name}"][data-task="session"]`),
        3,
        `${name} has a row on the timeline for each of its three rounds`,
      );
    }
    await expectVisible(
      timeline.locator('tr[data-step="implement"] td', { hasText: /^try 3 · round 3$/ }),
      "implement's third try is round 3's",
    );
    await expectCount(timeline.locator('tfoot tr[data-total]'), 4, "a total for each of the loop's three rounds, and the run's");
    await closeReceipt(page);
    if ((await stepBar(page, LOOPING.id, LOOPING.exhausted).count()) === 0)
      await page.locator(`#step-${LOOPING.exhausted} [data-step-open]`).click();
    const inspector = stepBar(page, LOOPING.id, LOOPING.exhausted);
    await expectVisible(inspector.locator('[data-part-said]'), `${LOOPING.exhausted}'s inspector draws what it said: it has signed off`);
    await expectVisible(
      inspector.locator('[data-step-tag]', { hasText: /^waiting$/i }),
      `the step inspector opens on a click on ${LOOPING.exhausted}, its tag saying it waits on you`,
    );
    await expectVisible(
      (await openFold(partOf(inspector, LOOPING.exhausted), 'detail')).locator('[data-note]', { hasText: LOOPING.notes.review }),
      `the inspector's Detail shows ${LOOPING.exhausted}'s note`,
    );
    await settled(page);

    await page.locator(`#step-${LOOPING.target} [data-step-open]`).click();
    const target = stepBar(page, LOOPING.id, LOOPING.target);
    const picker = target.locator(`[data-try-picker="${LOOPING.target}"]`);
    const rows = picker.locator('[data-try]');
    await expectCount(rows, 3, `${LOOPING.target}'s try picker, in its part in the bar, lists its three tries`);
    for (const [i, label] of ['try 1', 'try 2', 'try 3 (current)'].entries()) {
      await expectVisible(
        picker.locator(`[data-round="${i + 1}"] [data-try="${i + 1}"]`, { hasText: label }),
        `round ${i + 1} holds ${label}`,
      );
    }
    await expectVisible(picker.locator('[data-try="3"][data-selected]'), 'the current try is the one picked');
    await picker.locator('[data-try="2"]').click();
    await target.page().waitForURL((url) => url.searchParams.get('try') === `${LOOPING.target}:2`);
    await expectVisible(picker.locator('[data-try="2"][data-selected]'), 'try 2 picked, the address keeping it (?try=)');
    const said = target.locator('[data-part-said]');
    await expectVisible(
      said.getByText(LOOPING.earlier[1].implement, { exact: true }),
      `its Said is round 2's summary (${LOOPING.earlier[1].implement})`,
    );
    await readCloseout(target.locator('[data-part-gave]'), 'replies', (read) =>
      expectVisible(
        read.locator('li[data-answer]', { hasText: LOOPING.replied }),
        `and its Gave round 2's reply, as finding → answer · why`,
      ),
    );
    const detail = await openFold(partOf(target, LOOPING.target), 'detail');
    const shown = detail.locator('[data-shown-try="2"]');
    await expectVisible(shown.getByText('round 2 · try 2 (round)'), "its Detail's try shown is round 2's");
    await expectVisible(shown.getByText(`${LOOPING.id}-implement-2`, { exact: true }), 'which names its own task');
    await settled(page);
  },
} satisfies PageSpec;
