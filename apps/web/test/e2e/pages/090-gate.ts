import path from 'node:path';
import type { Page } from 'playwright';
import {
  backToRun,
  expectRendered,
  fed,
  openFold,
  openSendBack,
  photograph,
  readOn,
  themeOf,
  stepBar,
  isRunAction,
  openedPart,
} from '../board.ts';
import { expectCount, expectLeftOf, expectVisible, idle, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { GATED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT, storedAsks, storedRecordText, storeRecord } from '../world.ts';
import { SEAT_TOKEN } from '../served.ts';

/** Who the board's write is, as the approval records it: the person, under the seat's token, which the browser presents as its cookie. */
const SEATED = { kind: 'user', user: 'owner', token: SEAT_TOKEN };

/** Whose decision the approval is said to be: another user's, named beside the press. */
const RELAYED = { how: 'relayed', of: 'ann' };

export default {
  /**
   * The gate on the board: a run waiting at plan's gate, beside plan's main view, Approve and Send back beside what plan said and
   * gave on the same page. Refused
   * first, in a page of its own whose one refusal is the point: an approval of a step that is not gated, the page having read the gate and
   * the record lost it before Approve was pressed, in the package's words beside the button, and nothing written. Then approved from the
   * page, with words, on another user's word: the approval's file as `wf approve` writes it, and the page reads the approval under the
   * step. Taken back, and sent back from the page: the ask as `wf retry --message` writes it. Each file is taken back, so every page after this one reads the store as
   * seeded.
   */
  name: 'gate',
  route: `/runs/${GATED.id}`,
  expect: async (page) => {
    const { id, gated } = GATED;
    const seededRecord = storedRecordText(id);
    const approved = (r: { request: () => { method: () => string }; url: () => string }) =>
      r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, id, `/steps/${gated}/approve`);
    const retried = (r: { request: () => { method: () => string }; url: () => string }) =>
      r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, id, `/steps/${gated}/retry`);
    const gateOf = (p: Page) => p.locator(`section[aria-label="The gate of ${gated}"]`);
    const wordsOf = (p: Page) => gateOf(p).getByRole('textbox', { name: `A word for the steps after ${gated}` });
    const approveOf = (p: Page) => gateOf(p).getByRole('button', { name: 'Approve', exact: true });

    const framed = page.locator(`[data-run-ask="gate"][data-step="${gated}"]`);
    const line = `Approve ${gated}`;
    await expectVisible(framed, `the one frame that waits on you says ${gated} waits at its gate: ${line}`);
    await expectVisible(framed.locator('[data-gate-eyebrow]', { hasText: line }), `in its head: ${line}`);
    await expectCount(page.locator('[data-run-ask]'), 1, 'the run asks once: the approval is no question, and the gate is not said twice');
    await expectVisible(
      framed.locator(`section[aria-label="The gate of ${gated}"]`).getByRole('button', { name: 'Approve', exact: true }),
      'and the frame holds the one filled action, Approve',
    );

    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    const node = graph.locator(`[data-step="${gated}"]`);
    await expectVisible(node, `${gated} is a node of the graph`);

    await expectCount(
      page.getByText(/no longer reads as a workflow|has changed since this run started/),
      0,
      'no warning about the workflow folder: it reads as the workflow the run froze, its declared output with it',
    );
    const section = await openedPart(page, gated);
    await expectVisible(
      section.locator('[data-step-aside]').locator(`section[aria-label="The gate of ${gated}"]`),
      `${gated}'s page has its gate, beside its main view`,
    );
    await readOn(section, 'report', async (read) =>
      expectRendered((await openFold(read.locator('[data-part-said]'), 'account')).locator('[data-body]'), {
        heading: GATED.plan.heading,
        items: GATED.plan.items,
      }),
    );
    await readOn(section, 'approach', (read) =>
      expectVisible(read.getByText(GATED.output.approach), `the plan's approach is read beside its gate (${GATED.output.approach})`),
    );
    for (const [name, entries] of [
      ['steps', GATED.output.steps],
      ['risks', GATED.output.risks],
    ] as const) {
      await readOn(section, name, (read) => expectVisible(read.getByText(entries[0]), `its ${name}, ${entries.length} of them, drawn`));
    }
    await readOn(section, 'files', async (read) => {
      await expectCount(
        read.locator('[data-item]'),
        GATED.output.files.length,
        `its ${GATED.output.files.length} files are a list of items, a row each, by the widget its schema picks`,
      );
      await expectVisible(
        read.locator('[data-item-detail]').getByText(GATED.output.files[0].path),
        'the first one read whole, its path in it',
      );
    });
    await expectVisible(wordsOf(page), 'a box for the words to approve with');
    if (!(await approveOf(page).isEnabled())) throw new Refused('Approve is enabled with no words: an approval needs none');
    const backForm = gateOf(page).locator(`form[aria-label="Send ${gated} back"]`);
    const objection = backForm.getByRole('textbox', { name: 'What to change' });
    const sendBack = backForm.getByRole('button', { name: 'Send it back', exact: true });
    const openBack = () => gateOf(page).getByRole('button', { name: 'Send back', exact: true }).click();
    await expectCount(backForm, 0, 'the send-back is one press beside it, closed at first');
    await openBack();
    await expectVisible(objection, 'which opens the box that sends it back, in place');
    if (await sendBack.isEnabled()) throw new Refused('Send it back is disabled while there is no objection — it was enabled with none');
    await expectVisible(
      gateOf(page).getByRole('radio', { name: /^A new session/ }),
      'a new session as an option to continuing its session',
    );
    await openBack();
    await expectVisible(
      (await openFold(section, 'detail')).locator('dd', { hasText: /^awaiting approval$/ }),
      "the step's facts, in its Detail, say its gate awaits approval",
    );
    for (const gone of ['[data-layer="policy"]', '[data-outcome]'])
      await expectCount(gateOf(page).locator(gone), 0, `the gate draws no ${gone}: the step's page keeps it`);
    await expectCount(gateOf(page).getByText(`nemia approve ${id} ${gated}`), 0, 'nor the command line that does the same');
    await settled(page);
    await photograph(page, path.join(OUT, `gate-awaiting-${await themeOf(page)}.png`), { fullPage: true });
    await backToRun(page);

    const inspector = stepBar(page, id, gated);
    if ((await inspector.count()) === 0) await page.locator(`#step-${gated} [data-step-open]`).click();
    await expectVisible(inspector.locator('[data-plate-side="out"] [data-chip]').first(), `${gated}'s panel draws its chips`);
    await readOn(inspector, 'approach', (read) =>
      expectVisible(read.getByText(GATED.output.approach), `${gated}'s panel draws what it gave, its approach on its chip`),
    );
    await expectVisible(inspector.locator('[data-step-aside] [data-gate="awaiting"]'), `and ${gated}'s gate`);
    await expectCount(page.locator('[data-gate="awaiting"]'), 1, "the one gate on the run's page while the panel is open on it");
    await settled(page);
    await expectLeftOf(node, inspector, `${gated}'s node stands left of the sheet at 1280`);
    await photograph(page, path.join(OUT, `gate-inspector-${await themeOf(page)}.png`), { fullPage: true });
    await inspector.getByRole('button', { name: 'Close', exact: true }).click();
    await expectCount(inspector, 0, 'closed, so the rest of the page reads one gate');

    const refused = await page.context().newPage();
    try {
      const { problems } = watch(refused);
      const detailPath = `/api/runs/${id}`;
      const read = await (await refused.request.get(new URL(detailPath, page.url()).href)).text();
      await refused.route(
        (url) => url.pathname === detailPath,
        (route) => route.fulfill({ status: 200, contentType: 'application/json', body: read }),
      );
      await refused.goto(page.url(), { waitUntil: 'load' });
      await idle(refused);
      await openedPart(refused, gated);
      await expectVisible(approveOf(refused), 'Approve, on a page of its own whose every read of the run is held as it was first read');
      const { gates: _gates, ...ungated } = JSON.parse(seededRecord) as { gates?: string[] };
      storeRecord(id, JSON.stringify(ungated, null, 2));
      await wordsOf(refused).fill(GATED.words);
      const [answered] = await Promise.all([refused.waitForResponse(approved, { timeout: WAIT_MS }), approveOf(refused).click()]);
      const { message: error } = (await answered.json()) as { message?: string };
      if (
        answered.status() !== 409 ||
        !error?.startsWith(
          `${gated} has no gate: what waits on it is filed once it has signed off, with nobody's approval, so there is nothing to approve. ${id} is gated at no step.`,
        )
      ) {
        throw new Refused(
          `the package refuses an approval of a step that is not gated, as a run started without --gate reads — the api answered ${answered.status()}: ${JSON.stringify(error)}`,
        );
      }
      const refusal = gateOf(refused).locator('[data-refused]');
      await expectVisible(refusal.getByText('Not approved. The api refused it:'), 'the refusal is shown beside Approve, not swallowed');
      const shown = await refusal.locator('p.font-mono').textContent();
      if (shown !== error)
        throw new Refused(
          `the refusal beside Approve is the package's sentence, verbatim — it shows ${JSON.stringify(shown)}, and the api said ${JSON.stringify(error)}`,
        );
      if ((await wordsOf(refused).inputValue()) !== GATED.words)
        throw new Refused('the words stay in the box after a refusal, to approve with again');
      if (Object.keys(storedAsks(id)).length > 0)
        throw new Refused(`nothing is written on a refusal — the run's asks hold ${Object.keys(storedAsks(id)).join(', ')}`);
      await settled(refused);
      await photograph(refused, path.join(OUT, `gate-refused-${await themeOf(refused)}.png`), { fullPage: true });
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
      storeRecord(id, seededRecord);
      fed(id, gated, 'awaiting approval');
    }

    await openedPart(page, gated);
    await expectVisible(approveOf(page), `with its gate back on the record, ${gated} waits at it once the run is read again`);
    await wordsOf(page).fill(GATED.words);
    await gateOf(page).getByRole('button', { name: 'For someone else' }).click();
    await gateOf(page).getByRole('textbox', { name: 'Their user name' }).fill('ann');
    const [response] = await Promise.all([page.waitForResponse(approved, { timeout: WAIT_MS }), approveOf(page).click()]);
    if (response.status() !== 202)
      throw new Refused(
        `the api takes the approval, through the board's proxy — it answered ${response.status()}: ${await response.text()}`,
      );
    const took = (await response.json()) as { try?: unknown; at?: unknown; message?: unknown; file?: unknown };
    const file = `approve-${gated}-1`;
    if (took.try !== 1 || typeof took.at !== 'string' || took.message !== GATED.words || took.file !== `runs/${id}/asks/${file}`) {
      throw new Refused(
        `the api answers with the try approved, when, the words and the approval's name — it answered ${JSON.stringify(took)}`,
      );
    }
    const written = JSON.parse(storedAsks(id)[file] ?? 'null');
    if (
      JSON.stringify(written) !==
        JSON.stringify({ step: gated, try: 1, at: took.at, message: GATED.words, actor: SEATED, decided: RELAYED }) ||
      Object.keys(storedAsks(id)).length !== 1
    ) {
      throw new Refused(
        `the approval is written as wf approve writes it beside who sent it, and nothing else — the run's asks hold ${Object.keys(storedAsks(id)).join(', ')}, and ${file} holds ${JSON.stringify(written)}`,
      );
    }
    if (storedRecordText(id) !== seededRecord)
      throw new Refused(`the api writes nothing of the run's record — the store's record of ${id} changed`);

    const approval = section.locator(`section[aria-label="The approval of ${gated}"]`);
    await expectVisible(approval, `the approval shows under ${gated} once the run is read again`);
    const words = await approval.locator('[data-words]').textContent();
    if (words !== GATED.words) throw new Refused(`the approval's words are shown as they were written — it shows ${JSON.stringify(words)}`);
    await expectVisible(approval.locator('[data-decided="relayed"]', { hasText: "on ann's word" }), 'with whose decision it was');
    await expectVisible(approval.locator(`time[datetime="${took.at}"]`), 'with when it was given');
    await expectCount(gateOf(page), 0, 'and the gate is gone: nothing to approve');
    await expectCount(page.locator('[data-run-ask]:not([data-run-ask="sent"])'), 0, 'and the one ask with it: nobody is waited on');
    const detail = await openFold(section, 'detail');
    await expectVisible(
      detail.locator('dd', { hasText: /^approved, try 1$/ }),
      "the step's facts, in its Detail, say its gate is approved",
    );
    await expectCount(detail.locator('section[aria-label^="The approval of"]'), 0, 'and the approval itself is no part of it');
    await settled(page);
    await photograph(page, path.join(OUT, `gate-approved-${await themeOf(page)}.png`), { fullPage: true });

    dropStoredAsks(id);
    fed(id, gated, 'awaiting approval');
    await expectVisible(approveOf(page), `with the approval taken back, ${gated} waits at its gate again once the run is read again`);
    await expectCount(approval, 0, 'and its approval is gone from under it');
    await openSendBack(gateOf(page));
    await objection.fill(GATED.objection);
    const [sent] = await Promise.all([page.waitForResponse(retried, { timeout: WAIT_MS }), sendBack.click()]);
    if (sent.status() !== 202) throw new Refused(`the api takes the send-back — it answered ${sent.status()}: ${await sent.text()}`);
    const ask = `retry-${gated}-2`;
    const asked = JSON.parse(storedAsks(id)[ask] ?? 'null');
    if (asked?.step !== gated || asked?.try !== 2 || asked?.mode !== 'continue' || asked?.message !== GATED.objection) {
      throw new Refused(`the send-back is written as wf retry --message writes it — the run's ask ${ask} holds ${JSON.stringify(asked)}`);
    }
    await expectVisible(section.locator(`[data-sent-ask="${gated}"]`), `${gated}'s section says the send-back is sent`);
    await expectCount(gateOf(page), 0, 'and offers the gate no more: it is sent back');
    await settled(page);
    await photograph(page, path.join(OUT, `gate-sent-back-${await themeOf(page)}.png`), { fullPage: true });

    dropStoredAsks(id);
    fed(id, gated, 'awaiting approval');
    await expectVisible(approveOf(page), `with the send-back taken back, ${gated} waits at its gate again, and the page ends as it began`);
    await settled(page);
  },
} satisfies PageSpec;
