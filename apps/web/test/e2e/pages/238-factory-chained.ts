import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { cardOf, photographCard, wordsSaying } from '../canvas.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { CHAINED, DIAMOND, FACTORIES, onSeveralRepos, QUEUE, QUEUED_IN, refusedWhy, seedChained } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store } from '../world.ts';

export default {
  /**
   * A run of a factory started `--after` a run of the default factory that may still land is on its factory's floor as a ghost, dimmed and
   * dashed: its line says what it waits on in `wf get runs`'s words, the run it waits on a link to that run's page. The run it waits on, in
   * another factory, brings no card onto this floor, and no edge comes into the ghost. The run is taken back. Before it, the floor's lane:
   * the factory's two queued cards, in the queue's order, the try marked on the one its factory refused, each saying the repository its
   * factory gives its workflow — its only one; on two, `not wired`, the edit that wires it on hover, the factory's file then put back.
   */
  name: 'factory-chained',
  route: `/factories/${CHAINED.factory}`,
  expect: async (page) => {
    const theme = await themeOf(page);
    const parent = DIAMOND.running.id;
    const lane = page.locator('aside[aria-label="Queued cards"]');
    const ghosts = await lane.locator('a[data-ghost]').evaluateAll((links) => links.map((link) => link.getAttribute('data-ghost')));
    const queued = QUEUED_IN.hiring.map((card) => card.name);
    if (JSON.stringify(ghosts) !== JSON.stringify(queued)) {
      throw new Refused(
        `${CHAINED.factory}'s floor draws its queued cards as ghosts, in the queue's order — ${queued.join(', ')} — and never the card of no factory; it drew ${ghosts.join(', ') || 'none'}`,
      );
    }
    await expectTexts(
      lane.locator('[data-ghost-tried="refused"]'),
      [`not started, refused: ${refusedWhy(store!, path.join(store!, 'checkout'))}`],
      `one try is marked, on ${QUEUE.refused.name}: nobody has its workflow, in the package's words`,
    );
    await expectCount(lane.locator(`a[data-ghost="${QUEUE.refused.name}"] [data-ghost-tried="refused"]`), 1, 'and it is on that card');
    await expectTexts(
      lane.locator('[data-ghost-repo]'),
      queued.map(() => 'checkout'),
      "each ghost says the repository its factory gives its workflow, its only one, by its folder's name",
    );
    const { back } = onSeveralRepos(store!);
    try {
      await page.goto(page.url(), { waitUntil: 'load' });
      await idle(page);
      const unwired = lane.locator('[data-ghost-repo="not wired"]');
      await expectTexts(
        unwired,
        queued.map(() => 'not wired'),
        `on two repositories, wired to neither, each ghost says it is not wired`,
      );
      const title = (await unwired.first().getAttribute('title')) ?? '';
      if (
        !title.includes(`nemia edit factories/${CHAINED.factory}`) ||
        !title.includes(`workflowRepos.${QUEUE.first.workflow}`) ||
        !title.includes(FACTORIES.bare)
      )
        throw new Refused(`with the edit that wires it, and the folder names, on hover — its title is ${JSON.stringify(title)}`);
      await settled(page);
      await photograph(lane, path.join(OUT, `factory-chained-lane-unwired-${theme}.png`));
    } finally {
      back();
    }
    await page.goto(page.url(), { waitUntil: 'load' });
    await idle(page);
    seedChained(store!, path.join(store!, 'checkout'));
    try {
      const said = (
        (await (await page.request.get(new URL(`/api/runs/${parent}`, page.url()).href)).json()) as { status: { status: string } }
      ).status;
      if (said.status !== 'running')
        throw new Refused(
          `${parent}, which ${CHAINED.id} waits on, must still be running for it to wait; the api says it is ${said.status}`,
        );
      await page.goto(page.url(), { waitUntil: 'load' });
      await idle(page);
      const card = cardOf(page, CHAINED.id);
      await expectVisible(
        card.locator('[data-ghost-run]'),
        `${CHAINED.id}, waiting on ${parent}, is on ${CHAINED.factory}'s floor as a ghost`,
      );
      await expectVisible(wordsSaying(card, CHAINED.word), `its line says ${CHAINED.word} on hover, in wf get runs's words`);
      await expectVisible(
        card.locator(`a[data-run-mark="${parent}"][href="/runs/${parent}"]`),
        `${parent}, which it waits on, is a link to that run's page`,
      );
      await expectCount(cardOf(page, parent), 0, `${parent}, of the default factory, has no card on ${CHAINED.factory}'s floor`);
      await expectCount(page.locator(`.react-flow__edge[data-id$="->${CHAINED.id}"]`), 0, 'and no edge comes into the ghost');
      await settled(page);
      await photograph(page, path.join(OUT, `factory-chained-floor-${theme}.png`));
      await photographCard(page, card, path.join(OUT, `factory-chained-ghost-${theme}.png`));
    } finally {
      dropStoredRun(CHAINED.id);
    }
  },
} satisfies PageSpec;
