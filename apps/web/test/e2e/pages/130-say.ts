import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { fed, openFold, photograph, themeOf, isRunAction, openedPart } from '../board.ts';
import { expectCount, expectNone, expectVisible, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { attachedFiles, DRAFT_TRANSCRIPT, SAYING } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { heard, OUT, store, taskJournalWritten, taskJournalAppended, taskJournalOf } from '../world.ts';

export default {
  /**
   * The steering channel: words said to draft's running session from its session's page go through the api to the session's say file
   * and onto its record, where the detail on the step's own page, a press away and back, reads them. In a page of its own whose one
   * refusal is the point, words sent after the session ended while the page still shows it running are refused in the package's words
   * under the composer, which keeps them to send again, and nothing is said or journalled. The page follows a live session, whose
   * stream never finishes (`follows`). It takes its writes back, draft's task journal, the engine's feed, its conversation and its run
   * file as seeded, at work and told nothing, so each page after it, in either theme, reads the store as it was: the session's end goes
   * on the feed as the runtime writes it, and the feed cut back empties the api's memo of runs at rest; its run file says it completed,
   * which ends its follow, and the workflow feed says the step settled.
   */
  name: 'say',
  route: `/runs/${SAYING.run}/steps/${SAYING.step}/session`,
  follows: true,
  expect: async (page) => {
    const taskId = `${SAYING.run}-${SAYING.step}`;
    const seeded = taskJournalOf(store!, taskId);
    const conversation = path.join(store!, DRAFT_TRANSCRIPT);
    const seededConversation = fs.readFileSync(conversation, 'utf8');
    const { run: runFile } = attachedFiles(store!, `ae/${taskId}/1`);
    const listed = fs.readFileSync(runFile, 'utf8');
    const said = (r: { request: () => { method: () => string }; url: () => string }) =>
      r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, SAYING.run, `/steps/${SAYING.step}/say`);
    const boxOf = (p: Page) => p.locator(`section[aria-label="Say something to ${SAYING.step}"]`);
    const fieldOf = (p: Page) => boxOf(p).getByRole('textbox', { name: 'Message' });
    const sendOf = (p: Page) => boxOf(p).getByRole('button', { name: 'Send' });
    try {
      const top = page.locator('header[aria-label="The session"]');
      await expectVisible(
        top.getByRole('heading', { level: 1, name: `${SAYING.step}’s session`, exact: true }),
        'the page is headed by the session',
      );
      await expectVisible(top.locator('[data-following]'), 'a session in flight is followed live');
      const talk = page.getByRole('log', { name: "The step's conversation" });
      await expectVisible(talk.locator('[data-session-bubble="agent"]', { hasText: SAYING.line }), "the session's words so far");

      await expectVisible(boxOf(page).locator('[data-session-composer="open"]'), 'the composer is drawn for a session in flight');
      await expectCount(page.locator('[data-band="stopped"]'), 0, 'and no band stands in its place');
      if (await sendOf(page).isEnabled()) throw new Refused('Send is disabled while there is nothing to send');
      await fieldOf(page).fill(SAYING.words);
      const before = heard.length;
      const isSay = (url: URL) => isRunAction(url.pathname, SAYING.run, `/steps/${SAYING.step}/say`);
      let release = () => {};
      const released = new Promise<void>((done) => {
        release = done;
      });
      let asked = 0;
      await page.route(isSay, async (route) => {
        asked += 1;
        await released;
        await route.continue();
      });
      const answered = page.waitForResponse(said, { timeout: WAIT_MS });
      try {
        await sendOf(page).click();
        await expectVisible(boxOf(page).locator('[data-pending]'), 'while the api has not answered, the send waits');
        if ((await fieldOf(page).inputValue()) !== SAYING.words) throw new Refused('and the words stay in the box');
        if (await fieldOf(page).isEditable()) throw new Refused('which takes no others meanwhile');
        await fieldOf(page).press('Enter');
      } finally {
        release();
      }
      const response = await answered;
      await page.unroute(isSay);
      if (asked !== 1) throw new Refused(`Enter sends nothing more while the send is out — it was sent ${asked} times`);
      if (response.status() !== 202)
        throw new Refused(
          `the api takes the words, through the board's proxy — it answered ${response.status()}: ${await response.text()}`,
        );
      const entry = (await response.json()) as Record<'at' | 'attempt' | 'text' | 'after' | 'try' | 'taskId', unknown>;
      if (
        typeof entry.at !== 'string' ||
        entry.attempt !== 1 ||
        entry.text !== SAYING.words ||
        JSON.stringify(entry.after) !== JSON.stringify(SAYING.mark) ||
        entry.try !== 1 ||
        typeof entry.taskId !== 'string' ||
        Object.keys(entry).length !== 6
      ) {
        throw new Refused(
          `the api answers with the engine's entry, { at, attempt, text, after }, after the seeded conversation's last event, and the try and the task it reached, { try, taskId } — it answered ${JSON.stringify(entry)}`,
        );
      }
      const inbox = JSON.stringify({ text: SAYING.words });
      await expectNone(
        async () => (heard.length === before ? `it heard ${JSON.stringify(heard.slice(before))}` : null),
        "the words reached the session's say file once, as given",
      );
      if (heard.length !== before + 1 || JSON.stringify(heard.at(-1)) !== inbox) {
        throw new Refused(`the words reached the session's say file once, as given — it heard ${JSON.stringify(heard.slice(before))}`);
      }
      const object = (await (await page.request.get(new URL(`/api/runs/${SAYING.run}`, page.url()).href)).json()) as {
        status: { steps: Array<{ name: string; said?: unknown }> };
      };
      const onRecord = object.status.steps.find((s) => s.name === SAYING.step)?.said;
      const [{ by, actor, ...carried } = {}, ...others] = Array.isArray(onRecord)
        ? (onRecord as Array<{ by?: string; actor?: { kind?: string; user?: string } }>)
        : [];
      const byOwner = by !== undefined && actor?.kind === 'user' && actor.user === 'owner';
      const { try: _try, taskId: _task, ...journalled } = entry;
      if (!byOwner || others.length > 0 || JSON.stringify(carried) !== JSON.stringify(journalled)) {
        throw new Refused(
          `the step's detail carries what was said and by whom, off the engine's journal — it carries ${JSON.stringify(onRecord)}`,
        );
      }
      const told = talk.locator('[data-session-message="told"]', { hasText: SAYING.words });
      await expectVisible(told, 'the words, a turn of their own in the conversation');
      await expectVisible(told.getByText('You said, while it ran', { exact: false }), 'marked as yours, said while the session ran');
      await expectVisible(
        told.locator('[data-session-arrived]', { hasText: 'in its conversation' }),
        "the turn says the words are in the session's conversation, once its transcript, which the page follows, shows their arrival",
      );
      await expectCount(
        talk.locator('[data-session-marker="system"]', { hasText: SAYING.words }),
        0,
        "no quiet line with the words: the session's record of their arrival is the turn",
      );
      await expectCount(talk.getByText(SAYING.words, { exact: true }), 1, 'the words are drawn once');
      if ((await fieldOf(page).inputValue()) !== '') throw new Refused('the box is emptied once the words are said');
      await settled(page);
      await photograph(page, path.join(OUT, `say-said-${await themeOf(page)}.png`), { fullPage: true });

      await page.goto(new URL(`/runs/${SAYING.run}/steps/${SAYING.step}`, page.url()).href, { waitUntil: 'load' });
      const detail = await openFold(await openedPart(page, SAYING.step), 'detail');
      await expectVisible(
        detail.locator('[data-note]', { hasText: 'said to 1×' }),
        "the step's note, in its part's detail, says it was said to, in wf get runs's words",
      );
      await page.locator('[data-step-aside]').getByRole('link', { name: 'Open the session', exact: true }).click();
      await expectVisible(told, 'back on its page, the session still holds the words');
      await expectCount(talk.getByText(SAYING.words, { exact: true }), 1, 'drawn once');

      const refused = await page.context().newPage();
      try {
        const { problems } = watch(refused);
        const detailPath = `/api/runs/${SAYING.run}`;
        const read = await (await refused.request.get(new URL(detailPath, page.url()).href)).text();
        await refused.route(
          (url) => url.pathname === detailPath,
          (route) => route.fulfill({ status: 200, contentType: 'application/json', body: read }),
        );
        await refused.goto(page.url(), { waitUntil: 'load' });
        await expectVisible(
          boxOf(refused).locator('[data-session-composer="open"]'),
          'the composer, on a page of its own that holds the run as read before its session ends',
        );
        const end = new Date().toISOString();
        const ended = [
          {
            kind: 'ended',
            at: end,
            attempt: 1,
            sessionId: `ae/${SAYING.run}-${SAYING.step}/1`,
            nativeId: SAYING.sessionId,
            observed: 'done',
            reason: 'harness',
          },
          { kind: 'settled', at: end, outcome: 'succeeded' },
        ];
        taskJournalAppended(store!, taskId, ended.map((event) => `${JSON.stringify(event)}\n`).join(''));
        fs.writeFileSync(runFile, JSON.stringify({ ...(JSON.parse(listed) as object), state: 'completed' }));
        fed(SAYING.run, SAYING.step, 'succeeded');
        const journalled = taskJournalOf(store!, taskId);
        const heardBefore = heard.length;
        await fieldOf(refused).fill(SAYING.words);
        const [answered] = await Promise.all([refused.waitForResponse(said, { timeout: WAIT_MS }), sendOf(refused).click()]);
        const { message: error } = (await answered.json()) as { message?: string };
        const sentence = `${SAYING.step} is not running: try 1's task settled \`succeeded\`, so no session of it is there to hear anything.`;
        if (answered.status() !== 409 || !error?.startsWith(sentence)) {
          throw new Refused(
            `the package refuses words for a step whose session ended — the api answered ${answered.status()}: ${JSON.stringify(error)}`,
          );
        }
        await expectVisible(boxOf(refused).locator('[data-session-refused]'), 'the refusal is shown under the box, not swallowed');
        const shown = await boxOf(refused).locator('[data-session-refused] p.font-mono').textContent();
        if (shown !== error)
          throw new Refused(
            `the refusal under the box is the package's sentence, verbatim — it shows ${JSON.stringify(shown)}, and the api said ${JSON.stringify(error)}`,
          );
        if ((await fieldOf(refused).inputValue()) !== SAYING.words)
          throw new Refused('the words stay in the box after a refusal, to send again');
        if (heard.length !== heardBefore)
          throw new Refused(`nothing reaches the say file on a refusal — it heard ${JSON.stringify(heard.slice(heardBefore))}`);
        if (taskJournalOf(store!, taskId) !== journalled)
          throw new Refused(`nothing is journalled on a refusal — the journal of ${taskId} changed`);
        await settled(refused);
        await photograph(refused, path.join(OUT, `say-refused-${await themeOf(refused)}.png`), { fullPage: true });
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
      }
      await expectCount(
        top.locator('[data-following]'),
        0,
        'the page following draft stops following once its session has ended, before its conversation is taken back from under the stream',
      );
    } finally {
      taskJournalWritten(store!, taskId, seeded);
      fs.writeFileSync(conversation, seededConversation);
      fs.writeFileSync(runFile, listed);
      fs.rmSync(attachedFiles(store!, `ae/${taskId}/1`).say, { force: true });
      fed(SAYING.run, SAYING.step, 'running');
    }
    await expectVisible(
      boxOf(page).locator('[data-session-composer="open"]'),
      'with the writes taken back, the composer stands again once the run is read again',
    );
  },
} satisfies PageSpec;
