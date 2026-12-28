import fs from 'node:fs';
import path from 'node:path';
import { fed, herChat, openChat, passTaken, photograph, themeOf, isRunAction } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { AROUND_THE_GATE, ASKING, writeAsking } from '../seed.ts';
import type { Locator, Request } from 'playwright';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store, taskJournalDropped } from '../world.ts';

/** Her brief, naming the gated step and the step held on its budget by their links, as `bring-what-waits` teaches her. */
const BRIEF = [
  `Two steps wait on you. [${ASKING.gated} of ${ASKING.id}](/runs/${ASKING.id}?step=${ASKING.gated}) asks how the card is cut;`,
  `I would take Shape first, and send the answers with the approval.`,
  `[${ASKING.raised} of ${ASKING.id}](/runs/${ASKING.id}?step=${ASKING.raised}) is over its budget.`,
].join(' ');

export default {
  /**
   * A step her message links to is drawn under her words as the run's page's own part for it, read live: the gated step's gate, its
   * brief and its questions, and the step held on its budget, the Decide section's raise. Her bubble holds her words and none of the
   * step's questions. Answered in the chat, the approval goes to the step through the run's page's route, and the part then reads the
   * step as approved. The feed's line is written once a pass of the run controller has picked the approval up, as the tick writes it: a
   * run read before that pass still says the approval is sent, and no later line would have it read again. What the step asks besides,
   * a thing to do, is a row at the gate and under the approval. Each part is pictured whole at the dock's width too, in a window tall
   * enough that the dock holds it, since what a person presses is below the dock's fold. The link's button, hovered, preloads the run
   * it names and no run whose id holds its query; pressed, it still opens the run's page with the step's bar. Every write is taken
   * back, and the run with it.
   */
  name: 'chat-brought',
  route: '/runs',
  expect: async (page) => {
    const written = writeAsking(store!, [AROUND_THE_GATE.toDo]);
    const askedIn = (part: Locator) => part.locator(`[data-ask="${AROUND_THE_GATE.toDo.name}"][data-ask-stands="toDo"]`);
    const back = herChat({ session: 'up', said: [{ text: BRIEF }] });
    const { id, gated, raised, cut, where } = ASKING;
    try {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const panel = await openChat(page);
      const gate = panel.locator(`[data-chat-brought="gate"][data-run="${id}"][data-step="${gated}"]`);
      await expectVisible(
        gate.locator(`section[aria-label="The gate of ${gated}"]`),
        "the gated step's gate, the one the run's page draws",
      );
      await expectVisible(askedIn(gate), 'and what the step asks besides, a thing to do');
      const asked = gate.locator('[data-asked="Questions"]');
      await expectCount(asked.locator('fieldset[data-question]'), 2, 'a field for each question the step asks');
      const bubble = panel.locator('[data-chat-bubble="agent"]');
      for (const title of [cut.title, where.title])
        await expectCount(bubble.filter({ hasText: title }), 0, `her words hold no copy of the step's question ${JSON.stringify(title)}`);

      const raise = panel.locator(`[data-chat-brought="answer"][data-step="${raised}"]`);
      await expectVisible(
        raise.locator(`[data-offer="raise"][data-step="${raised}"]`),
        'the step over its budget, the Decide row that raises it',
      );

      const approve = gate.getByRole('button', { name: 'Answer and approve', exact: true });
      if (await approve.isEnabled()) throw new Refused('Approve waits for every answer, as on the run page');
      await gate.scrollIntoViewIfNeeded();
      await settled(page);
      const theme = await themeOf(page);
      await photograph(panel, path.join(OUT, `chat-brought-waiting-${theme}.png`));
      const size = page.viewportSize() ?? { width: 1280, height: 800 };
      await page.setViewportSize({ width: size.width, height: 2400 });
      for (const [part, what] of [
        [gate, 'gate'],
        [raise, 'raise'],
      ] as const) {
        await part.scrollIntoViewIfNeeded();
        await settled(page);
        await photograph(part, path.join(OUT, `chat-brought-${what}-${theme}.png`));
      }
      await page.setViewportSize(size);

      await asked.locator(`fieldset[data-question="${where.title}"] label[data-option="${where.options[1].label}"]`).click();
      const [approved] = await Promise.all([
        page.waitForResponse(
          (r) => r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, id, `/steps/${gated}/approve`),
          { timeout: WAIT_MS },
        ),
        approve.click(),
      ]);
      if (approved.status() !== 202) throw new Refused(`the api takes the approval from the chat — it answered ${approved.status()}`);
      await passTaken(page);
      fed(id, gated, 'approved');
      const settledPart = panel.locator(`[data-chat-brought="settled"][data-step="${gated}"]`);
      await expectVisible(settledPart.locator(`section[aria-label="The approval of ${gated}"]`), 'read again, the step shows its approval');
      await expectVisible(
        askedIn(settledPart.locator(`section[aria-label="The approval of ${gated}"]`)),
        'with the thing to do under it, still open',
      );
      await expectCount(settledPart.getByRole('button', { name: 'Approve', exact: true }), 0, 'and offers no answer the api would refuse');
      await settledPart.scrollIntoViewIfNeeded();
      await settled(page);
      await photograph(panel, path.join(OUT, `chat-brought-answered-${await themeOf(page)}.png`));

      const link = panel.getByRole('link', { name: `${gated} of ${id}`, exact: true });
      const read: string[] = [];
      const reads = (request: Request) => void read.push(new URL(request.url()).pathname);
      page.on('request', reads);
      await link.hover();
      await idle(page);
      page.off('request', reads);
      const queried = read.filter((pathname) => pathname.startsWith('/api/runs/') && decodeURIComponent(pathname).includes('?'));
      if (queried.length > 0) throw new Refused(`the link's preload reads the run it names — it read ${queried.join(', ')}`);
      await link.click();
      await page.waitForURL((url) => url.pathname === `/runs/${id}` && (url.searchParams.get('bar') ?? '') === `step:${id}/${gated}`, {
        timeout: WAIT_MS,
      });
    } finally {
      back();
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(ASKING.id);
      fed(id, 'removed');
    }
  },
} satisfies PageSpec;
