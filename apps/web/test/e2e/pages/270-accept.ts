import path from 'node:path';
import { fed, openFold, photograph, themeOf, isRunAction, openedPart, backToRun } from '../board.ts';
import { expectCount, expectVisible, Refused, settled, WAIT_MS } from '../checks.ts';
import { LOOPING } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT, storedAsks, storedRecordText } from '../world.ts';
import { SEAT_TOKEN } from '../served.ts';

/** Who the board's write is, as the approval records it: the person, under the seat's token, which the browser presents as its cookie. */
const SEATED = { kind: 'user', user: 'owner', token: SEAT_TOKEN };

export default {
  /**
   * `nemia approve` of a loop out of rounds as a button: review on round 3 of 3 and asking again, its work accepted as it stands
   * by the fix its step's part offers, with a reason, through `POST …/approve`. The api calls the package's `accept()`, which writes
   * the acceptance as `nemia approve` does and nothing else, and the page reads the run move:
   * the loop is over on the person's word, and nobody is waited
   * on. Taken back, so every page after this one, and this one in the other theme, reads the store as seeded.
   */
  name: 'accept',
  route: `/runs/${LOOPING.id}`,
  expect: async (page) => {
    const { id, exhausted: step } = LOOPING;
    if (Object.keys(storedAsks(id)).length > 0)
      throw new Refused(
        `the store is as seeded before the page presses anything — the run's asks hold ${Object.keys(storedAsks(id)).join(', ')}`,
      );
    const seededRecord = storedRecordText(id);
    const row = (await openedPart(page, step)).locator(
      `[data-part-asks] [data-fixes="${step}"] [data-fix-of="Approve the work as it stands"]`,
    );
    const reason = row.getByRole('textbox', { name: 'Reason', exact: true });
    const press = row.locator('[data-fix-press]');
    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    const chip = graph.locator(`[data-step="${step}"][data-state="exhausted"]`);
    const section = await openedPart(page, step);
    const waiting = page.locator(`section[aria-label="Waits on you"][data-step="${step}"], [data-ask-link="${step}"]`).first();

    await expectVisible(
      row.getByText(`nemia approve ${id} ${step} --message`),
      `${step}'s part offers its own approve line, with the reason a loop's requires`,
    );
    await expectVisible(reason, `a box for the reason ${step} is accepted`);
    if (await press.isEnabled())
      throw new Refused('Accept is disabled while there is no reason, as the CLI waits for --message — it was enabled with none');
    await reason.fill('   ');
    if (await press.isEnabled()) throw new Refused('Accept is disabled while the reason is only whitespace — it was enabled');
    await backToRun(page);
    await expectVisible(chip, `${step} reads rounds exhausted before it is accepted`);
    await openedPart(page, step);

    const message = 'Good enough to ship: the two findings left are for a later run.';
    await reason.fill(message);
    const accepted = (r: { request: () => { method: () => string }; url: () => string }) =>
      r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, id, `/steps/${step}/approve`);
    try {
      const [response] = await Promise.all([page.waitForResponse(accepted, { timeout: WAIT_MS }), press.click()]);
      if (response.status() !== 202)
        throw new Refused(
          `the api takes the acceptance, through the board's proxy — it answered ${response.status()}: ${await response.text()}`,
        );
      const took = (await response.json()) as { step?: unknown; try?: unknown; at?: unknown; message?: unknown; file?: unknown };
      const file = `accept-${step}-3`;
      if (
        took.step !== step ||
        took.try !== 3 ||
        typeof took.at !== 'string' ||
        took.message !== message ||
        took.file !== `runs/${id}/asks/${file}`
      ) {
        throw new Refused(
          `the api answers with the step, the try accepted, when, the words and the acceptance's file — it answered ${JSON.stringify(took)}`,
        );
      }
      const written = JSON.parse(storedAsks(id)[file] ?? 'null');
      if (
        JSON.stringify(written) !== JSON.stringify({ step, try: 3, at: took.at, message, actor: SEATED, decided: { how: 'own' } }) ||
        Object.keys(storedAsks(id)).length !== 1
      ) {
        throw new Refused(
          `the acceptance is written as nemia approve writes it beside who sent it and whose decision it was, and nothing else — the run's asks hold ${Object.keys(storedAsks(id)).join(', ')}, and ${file} holds ${JSON.stringify(written)}`,
        );
      }
      if (storedRecordText(id) !== seededRecord)
        throw new Refused(`the api writes nothing of the run's record — the store's record of ${id} changed`);

      await expectVisible(
        (await openFold(section, 'detail')).locator('[data-note]', { hasText: `accepted as it stands at ${took.at}, its findings open` }),
        `${step}'s note says it was accepted as it stands, as wf get runs says it`,
      );
      await expectCount(row, 0, 'and its part offers its approval no more');
      await backToRun(page);
      await expectCount(chip, 0, `${step} no longer reads rounds exhausted`);
      await expectCount(waiting, 0, `the run's page no longer says ${step} is waiting on you`);
      await settled(page);
      await photograph(page, path.join(OUT, `accept-accepted-${await themeOf(page)}.png`), { fullPage: true });
    } finally {
      dropStoredAsks(id);
      fed(id, step, 'rounds exhausted');
    }

    await expectVisible(chip, `with the acceptance taken back, ${step} reads rounds exhausted again`);
    await expectVisible(waiting, `and ${step} is waiting on you again`);
    await openedPart(page, step);
    await expectVisible(row.getByText(`nemia approve ${id} ${step} --message`), 'and its part offers its approval again');
    await settled(page);
  },
} satisfies PageSpec;
