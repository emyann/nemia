import type * as RunObject from 'objects';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import type { Paused } from '../../../src/lib/api/pause.ts';

import { finishingSentence } from '../../../src/lib/pause.ts';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { FAKE, GATED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** The machine bar's pause: its one button. */
/** Whether `url` is the read of the store's pause (`GET /api/pause?include=paused`), never what a pause at once would stop. */
const pausedRead = (url: URL) => url.pathname === '/api/pause' && url.searchParams.get('include') === 'paused';

const pauseOf = (page: Page) => page.locator('footer[data-machine-bar] button[data-pause]');

/** The pause's popover. */
const popoverOf = (page: Page) => page.locator('[data-pause-popover]');

/** Why the page pauses all factories, given in the popover. */
const WHY = 'merging by hand on main';

/** Refuses unless the machine bar's pause stands at its end, after the gauges button. */
async function afterTheGauges(page: Page) {
  const order = await page
    .locator('footer[data-machine-bar]')
    .locator('[data-pause], [data-gauges-button]')
    .evaluateAll((all) => all.map((el) => ('pause' in (el as HTMLElement).dataset ? 'pause' : 'gauges')));
  if (order.join() !== 'gauges,pause') throw new Refused(`the pause stands after the gauges — the bar stands ${order.join(', ')}`);
}

/** Refuses unless the popover's heading is `state`: Running, Pausing or Paused. */
const headed = (page: Page, state: string) =>
  expectTexts(popoverOf(page).getByRole('heading'), [state], `the popover's heading is the state, ${state}`);

/**
 * What the package says of a step whose check the pause holds (`judgedRow` in the package's list.ts): its codes, which the board draws
 * by, and its words, the message and the note beside it, which it only shows.
 */
const HELD_WORDS = {
  phase: 'pending',
  reason: 'Waiting',
  on: 'pause',
  via: null,
  message: 'waiting on the pause',
  verdict: { result: 'running', exit: null },
  note: 'its check is filed on nemia resume',
} as const satisfies Partial<Step>;

/** A step of a run's object, as its status holds it. */
type Step = RunObject.RunStepStatus;

/** The person's word the chip draws for that reason (`lib/words.ts`). */
const PAUSE_WORD = 'paused';

/** Whether `url` is the read of FAKE's run, never one of its steps'. */
const fakeRead = (url: URL) => url.pathname === `/api/runs/${FAKE.id}`;

/**
 * Opens FAKE's page with the api's read of its object held with `route`, its refused step worded as the package words a step whose check
 * the pause holds; refuses unless the step's chip is drawn waiting, in those words; photographs its graph, wide and on a phone's screen;
 * and goes back to the Factory.
 */
async function heldRun(page: Page, theme: string) {
  const size = page.viewportSize();
  await page.route(fakeRead, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const read = (await (await route.fetch()).json()) as RunObject.Run;
    const steps = read.status.steps.map((s) => (s.name === FAKE.refused ? { ...s, ...HELD_WORDS } : s));
    // oxlint-disable-next-line landmines-testing/no-test-doubles -- held words on the api's own read: no seeded run holds them
    return route.fulfill({ json: { ...read, status: { ...read.status, steps } } });
  });
  try {
    await page.goto(new URL(`/runs/${FAKE.id}`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    const node = graph.locator(`.react-flow__node[data-id="${FAKE.refused}"]`);
    await expectTexts(
      node.locator('[data-state="waiting"]'),
      [PAUSE_WORD],
      'a step whose check the pause holds is drawn waiting on the pause, never checking',
    );
    await settled(page);
    await photograph(graph, path.join(OUT, `pause-run-${theme}.png`));
    await page.setViewportSize({ width: 390, height: 844 });
    await idle(page);
    await settled(page);
    await photograph(graph, path.join(OUT, `pause-run-phone-${theme}.png`));
  } finally {
    if (size) await page.setViewportSize(size);
    await page.unroute(fakeRead);
  }
  await page.goto(new URL('/factories/default', page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** Opens the popover and photographs the machine bar's corner with it, as `<what>`. */
async function opened(page: Page, what: string) {
  await pauseOf(page).click();
  await expectVisible(popoverOf(page), 'the button opens its popover');
  await settled(page);
  await photograph(page, path.join(OUT, `pause-${what}-${await themeOf(page)}.png`));
}

export default {
  /**
   * All factories paused and resumed from the machine bar's one button, after the gauges, as `wf pause` and `wf resume` do
   * (`POST` and `DELETE /api/pause`), on the Factory. The popover's heading is the state: Running, Pausing or Paused. Running, the button
   * is a pause icon; its popover says what pausing all factories does and offers Pause… beside Stop now… (`stop-now`'s page).
   * Pause… asks an optional why, and once sent the pause's file holds it and the popover says since when, by whom and why: `Pausing · N`
   * while the seed's sessions are at work, as the api reads them, its popover naming each; once nothing finishes and two steps'
   * checks are held — the api's answer held with `route` — `Paused, 2 checks held`, its popover
   * naming each; and on the run's page that step's chip is drawn waiting, `paused`, the api's read of the run held with
   * `route` as the package words it. Which tasks finish, and which checks are held, is the package's judgement, proven in its own tests
   * (`packages/agent-orchestrator/src/tick/pause.test.ts`). On a phone's screen the button is still there, and its popover fits. Resume,
   * in the popover, takes the file away. The window's size is put back.
   */
  name: 'pause',
  route: '/factories/default',
  expect: async (page) => {
    const file = path.join(store!, 'cordon');
    const theme = await themeOf(page);
    const button = pauseOf(page);
    const popover = popoverOf(page);
    const size = page.viewportSize();
    try {
      await expectVisible(button.and(page.locator('[data-pause="running"]')), 'the machine bar has the pause, all factories running');
      await expectVisible(
        button.and(page.locator('.border-outline-variant:not([data-cut-button])')),
        'the pause is outlined: the machine bar holds no filled button',
      );
      await afterTheGauges(page);
      if (fs.existsSync(file)) throw new Refused(`no pause before the page puts one — ${file} is there`);
      await opened(page, 'running');
      await headed(page, 'Running');
      await expectVisible(
        popover
          .locator('[data-pause-line]')
          .getByText(/^Pause all factories: nothing new starts, and each working session stops when its current tool call ends/),
        "its popover says what pausing does, to all factories: each session stops at its tool call's end",
      );
      await expectTexts(
        popover.locator('[data-pause-actions] li'),
        ['Pause…', 'Stop now…'],
        'its actions: Pause… and Stop now…, all factories running',
      );

      await popover.getByRole('button', { name: 'Pause…' }).click();
      await expectVisible(popover.getByText('Pause all factories', { exact: true }), 'Pause… asks why first');
      if (fs.existsSync(file)) throw new Refused(`nothing is put while it asks why — ${file} is there`);
      await popover.locator('[data-pause-why] input').fill(WHY);
      await settled(page);
      await photograph(page, path.join(OUT, `pause-why-${theme}.png`));
      await popover.getByRole('button', { name: 'Pause', exact: true }).click();
      await expectCount(popover, 0, 'sent, the popover closes once the api answered');
      if (!fs.existsSync(file)) throw new Refused(`the popover put the pause once the api answered — ${file} is not there`);
      const put = JSON.parse(fs.readFileSync(file, 'utf8')) as { at: string; by: string; why?: string; timeoutMs?: number };
      if (put.timeoutMs !== 600_000)
        throw new Refused(`the pause carries the store's timeout, 10 min by default — its file holds ${JSON.stringify(put.timeoutMs)}`);
      if (put.why !== WHY) throw new Refused(`the pause's file holds the why given, "${WHY}" — it holds ${JSON.stringify(put.why)}`);
      const read = ((await (await page.request.get(new URL('/api/pause?include=paused', page.url()).href)).json()) as { paused: Paused })
        .paused;
      const count = read.finishing.length;
      const sessions = read.finishing.filter((f) => f.kind === 'session').length;
      if (count === 0) throw new Refused("the seeded store has sessions at work, which finish under the pause — the api's read names none");
      await expectTexts(
        button.and(page.locator(`[data-pause="pausing"][data-finishing="${count}"]`)),
        [`Pausing · ${count}`],
        `with the seed's sessions at work, the button says Pausing · ${count}, as the api reads it`,
      );
      await opened(page, 'pausing');
      await headed(page, 'Pausing');
      await expectVisible(
        popover
          .locator('[data-pause-line]')
          .getByText(
            new RegExp(
              `^Pausing: ${sessions} sessions? finishing a tool call, cut in (?:8|9|10)m — paused since .+ by ${put.by}: ${WHY}\\. Nothing new starts, and each working session stops when its current tool call ends`,
            ),
          ),
        'its popover says how many sessions finish a tool call, when they are cut, since when, by whom and why',
      );
      await expectTexts(popover.locator('[data-pause-finishing] li'), read.finishing.map(finishingSentence), 'and names each');
      await expectTexts(
        popover.locator('[data-pause-actions] li'),
        ['Stop now…', 'Resume'],
        "its actions: Stop now… and Resume, a pause standing while each session stops at its tool call's end",
      );
      await page.keyboard.press('Escape');
      await expectCount(popover, 0, 'Escape closes the popover');

      const calling = { run: FAKE.id, step: FAKE.refused, kind: 'session', calling: 'Bash' };
      await page.route(pausedRead, (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ json: { paused: { pause: put, finishing: [calling], parked: [], held: [] } } })
          : route.fallback(),
      );
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await opened(page, 'calling');
      await expectTexts(
        popover.locator('[data-pause-finishing] li'),
        [`${FAKE.id}'s ${FAKE.refused} is finishing: its call to Bash runs`],
        'a session in a tool call is named by its call, which a restart of the daemon waits for',
      );
      await page.keyboard.press('Escape');
      await page.unroute(pausedRead);

      const held = { run: FAKE.id, step: FAKE.refused };
      const alsoHeld = { run: GATED.id, step: 'ship' };
      await page.route(pausedRead, (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ json: { paused: { pause: put, finishing: [], parked: [], held: [alsoHeld, held] } } })
          : route.fallback(),
      );
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectTexts(button.and(page.locator('[data-pause="paused"]')), ['Paused'], 'once nothing finishes, the button says Paused');
      await opened(page, 'paused');
      await headed(page, 'Paused');
      await expectVisible(
        popover
          .locator('[data-pause-line]')
          .getByText(new RegExp(`^Paused since .+ by ${put.by}: ${WHY}\\. Nothing runs and nothing new starts, 2 checks held\\.$`)),
        'its popover says since when, by whom and why, and how many checks it holds',
      );
      await expectTexts(
        popover.locator('[data-pause-held] li'),
        [
          `${GATED.id}'s ship has signed off, and its check waits on the resume`,
          `${FAKE.id}'s ${FAKE.refused} has signed off, and its check waits on the resume`,
        ],
        'and each check it holds',
      );
      await page.keyboard.press('Escape');
      await heldRun(page, theme);
      await page.unroute(pausedRead);
      await page.reload({ waitUntil: 'load' });
      await idle(page);

      await expectVisible(button.and(page.locator('[data-pause="pausing"]')), 'read again, the pause still stands');
      await page.setViewportSize({ width: 390, height: 844 });
      await expectVisible(button.and(page.locator('[data-pause="pausing"]')), "on a phone's screen, the bar keeps the pause");
      await opened(page, 'phone');
      await page.keyboard.press('Escape');
      if (size) await page.setViewportSize(size);

      await pauseOf(page).click();
      await popover.getByRole('button', { name: 'Resume' }).click();
      await expectVisible(button.and(page.locator('[data-pause="running"]')), 'Resume resumes all factories');
      if (fs.existsSync(file)) throw new Refused(`Resume took the pause away once the api answered — ${file} is still there`);
      await expectCount(popover, 0, 'the popover closes once the api answered');
    } finally {
      await page.unroute(pausedRead);
      fs.rmSync(file, { force: true });
      fs.rmSync(`${file}.lifted`, { force: true });
      if (size) await page.setViewportSize(size);
      await idle(page);
    }
  },
} satisfies PageSpec;
