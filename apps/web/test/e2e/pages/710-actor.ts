import path from 'node:path';
import { fed, openFold, passTaken, photograph, themeOf, openedPart, backToRun } from '../board.ts';
import { expectTexts, idle, settled } from '../checks.ts';
import { HELD, REGATED, takeBackRegated, writeRegated } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredMarker, OUT, plantStoredMarker, store, storeAsk, storedAsks } from '../world.ts';

/** Who approved REGATED's plan, as the approval's file says it: the person, under the token named `laptop`. */
const APPROVER = { kind: 'user', user: 'owner', token: 'laptop' } as const;

/** Who held REGATED, as the hold's file says it: the user operator, by its token `ops`. */
const HOLDER = { kind: 'user', user: 'operator', token: 'ops' } as const;

/** The hold the page writes on REGATED, until HELD lands. */

export default {
  /**
   * Who made a write is drawn beside it, in objects' words of the actor: REGATED is written with plan's approval made by the user owner on
   * the token `laptop`, and held until HELD by the user `operator` on its token `ops`, each as its file keeps the actor. The run's page
   * says each under the write — plan's approval, in its part's Detail, `owner, on laptop`, and the hold, `operator, on
   * ops` — then both files are taken back, from the runs page so no read finds the run gone, its record before its files
   * (`takeBackRegated`), and the feed told: every page after reads the store as seeded.
   */
  name: 'actor',
  route: '/runs',
  expect: async (page) => {
    try {
      writeRegated(store!, Date.now());
      const approved = JSON.parse(storedAsks(REGATED.id)['approve-plan-1']) as Record<string, unknown>;
      storeAsk(REGATED.id, 'approve-plan-1', `${JSON.stringify({ ...approved, actor: APPROVER })}\n`);
      plantStoredMarker(
        REGATED.id,
        'hold',
        JSON.stringify({ at: new Date().toISOString(), until: [HELD.id], by: 'operator', actor: HOLDER }, null, 2),
      );
      fed(REGATED.id, 'held');
      await page.goto(new URL(`/runs/${REGATED.id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const detail = await openFold(await openedPart(page, 'plan'), 'detail');
      const byPerson = detail.locator('section[aria-label="The approval of plan"] [data-actor="user"]');
      await expectTexts(byPerson, ['owner, on laptop'], "plan's approval says the owner made it, on the token laptop");
      await backToRun(page);
      const byAgent = page.locator('section[aria-label="Held"] [data-actor="user"]');
      await expectTexts(byAgent, ['operator, on ops'], 'the hold says the user operator put it, on its token ops');
      await byAgent.scrollIntoViewIfNeeded();
      await settled(page);
      await photograph(page, path.join(OUT, `actor-run-${await themeOf(page)}.png`));
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
    } finally {
      dropStoredMarker(REGATED.id, 'hold');
      dropStoredMarker(REGATED.id, 'unheld');
      await takeBackRegated(store!, () => passTaken(page));
      fed(REGATED.id, 'gone');
    }
  },
} satisfies PageSpec;
