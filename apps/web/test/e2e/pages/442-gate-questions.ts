import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { actorWords, type Actor } from 'objects';
import { fed, photograph, readCloseout, themeOf, isRunAction, openedPart, openSendBack } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { ASKING, writeAsking } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, dropStoredRun, OUT, store, storedAsks, taskJournalDropped } from '../world.ts';

/** The labels chosen on the question titled `title`, in `where`: the options' tiles selected, by the label each names. */
const chosenOn = (where: Locator, title: string) =>
  where
    .locator(`fieldset[data-question="${title}"] label[data-option][data-selected]`)
    .evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-option') ?? '')) satisfies Promise<string[]>;

/** The JSON of ASKING's ask `name`, or nothing where the store holds none. */
const askIn = (name: string) =>
  JSON.parse(storedAsks(ASKING.id)[name] ?? '{}') as {
    message?: string;
    mode?: string;
    step?: string;
    try?: number;
    actor?: Actor;
  };

/** Whether `r` is the POST of `verb` on the gated step. */
const posted = (verb: string) => (r: { request: () => { method: () => string }; url: () => string }) =>
  r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, ASKING.id, `/steps/${ASKING.gated}/${verb}`);

/** That the gate opens with its pick chosen and the question with none open. */
async function opensAt(gate: Locator) {
  const { cut, where } = ASKING;
  const asked = gate.locator('[data-gate-questions]');
  const cutChosen = await chosenOn(asked, cut.title);
  if (cutChosen.join() !== cut.recommended || (await chosenOn(asked, where.title)).length)
    throw new Refused(
      `the gate opens with ${JSON.stringify(cut.recommended)} chosen and the question with no recommendation open — it chose ${JSON.stringify(cutChosen)}`,
    );
}

/** The question with no pick answered as a person would, by a click on its option, in the gate or in the closeout's reader. */
async function answer(page: Page, asked: Locator) {
  const { where } = ASKING;
  await asked.locator(`fieldset[data-question="${where.title}"] label[data-option="${where.options[1].label}"]`).click();
  await settled(page);
}

/** That the closeout, read once approved, frames each option the person chose and says `actor` answered, with nothing to press. */
async function answeredIn(read: Locator, actor: Actor) {
  const { cut, where } = ASKING;
  await expectVisible(read.locator('[data-questions-state="settled"]'), 'the approved closeout shows its questions answered');
  const chosen = await read.locator('li[data-chosen]').evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-option')));
  if (chosen.join() !== [cut.recommended, where.options[1].label].join())
    throw new Refused(`the closeout marks what the person chose, and that alone — it marks ${JSON.stringify(chosen)}`);
  await expectVisible(read.locator('[data-given]', { hasText: `Answered by ${actorWords(actor)}` }), 'and says who answered');
  await expectVisible(read.locator('[data-given]', { hasText: ASKING.note }), 'with their note');
  await expectCount(read.locator('[data-questions] :is(input, textarea, button)'), 0, 'with nothing left to answer');
}

export default {
  /**
   * A gate whose step asks questions as data: they are drawn in what its part asks of you, and in the closeout's reader, over one draft.
   * The gate's press waits — disabled, what is unanswered said under it — until each has a choice. The recommended one is chosen as the
   * gate opens, a click in the reader chooses the other, and the gate shows it; then the approval goes with its note, the api writes the
   * approval's words in the package's: whose questions they answer, each answer, the note, and the reader marks what was chosen and says
   * who answered. Taken back, the questions open afresh, and the same answers, given at the gate, go with a send-back to the gated step,
   * the objection their note, written as the next try's words. Each write is taken back, and the run with them.
   */
  name: 'gate-questions',
  route: '/runs',
  expect: async (page) => {
    const written = writeAsking(store!);
    const { id, gated, cut, where } = ASKING;
    try {
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const theme = await themeOf(page);
      await openedPart(page, gated);
      const gate = page.locator(`section[aria-label="The gate of ${gated}"]`);
      const asked = gate.locator('[data-gate-questions]');
      await expectVisible(asked, `${gated}'s gate asks its questions`);
      await expectCount(asked.locator('fieldset[data-question]'), 2, 'a field for each question it asks');
      const approve = gate.getByRole('button', { name: 'Answer and approve', exact: true });
      if (await approve.isEnabled()) throw new Refused('Approve waits for every answer — it was enabled with one left');
      const waits = (await gate.locator('[data-gate-waits]').textContent()) ?? '';
      if (!waits.includes(where.title) || waits.includes(cut.title))
        throw new Refused(`the gate says which question is left, ${where.title}, and no other — it says ${waits}`);
      await settled(page);
      await photograph(gate, path.join(OUT, `gate-questions-unanswered-${theme}.png`));

      await opensAt(gate);
      await readCloseout((await openedPart(page, gated)).locator('[data-part-gave]'), 'open', (read) =>
        answer(page, read.locator('[data-questions="open"][data-questions-state="open"]')),
      );
      const inGate = await chosenOn(asked, where.title);
      if (inGate.join() !== where.options[1].label)
        throw new Refused(`an option pressed in the reader is chosen at the gate — it chose ${JSON.stringify(inGate)}`);
      const note = gate.getByRole('textbox', { name: `A word for the steps after ${gated}` });
      await note.fill(ASKING.note);
      await expectVisible(
        gate.locator('form[aria-label^="Approve"] button[type="submit"]:enabled'),
        'every question answered, Approve is offered',
      );
      await settled(page);
      await photograph(gate, path.join(OUT, `gate-questions-answered-${theme}.png`));

      const [approved] = await Promise.all([page.waitForResponse(posted('approve'), { timeout: WAIT_MS }), approve.click()]);
      if (approved.status() !== 202)
        throw new Refused(`the api takes the approval with its answers — it answered ${approved.status()}: ${await approved.text()}`);
      const blocks = [
        `1. ${cut.title}\n   Chose: ${cut.recommended} — ${cut.options[0].meaning}`,
        `2. ${where.title}\n   Chose: ${where.options[1].label} — ${where.options[1].meaning}`,
      ];
      const approval = askIn(`approve-${gated}-1`);
      const answeredBy = (actor: Actor | undefined) => `Answered by: ${actor ? actorWords(actor) : 'nobody'}`;
      const words = [`The person's answers to ${gated}'s questions:`, ...blocks, `Note: ${ASKING.note}`, answeredBy(approval.actor)];
      const { actor } = approval;
      if (!actor || approval.message !== words.join('\n\n'))
        throw new Refused(`the approval's words are the answers, in the package's words — it holds ${JSON.stringify(approval)}`);
      await expectVisible(
        (await openedPart(page, gated)).locator(`section[aria-label="The approval of ${gated}"] [data-words]`, {
          hasText: `The person's answers to ${gated}'s questions:`,
        }),
        `the approval shows in ${gated}'s part, its words the answers`,
      );

      await readCloseout((await openedPart(page, gated)).locator('[data-part-gave]'), 'open', (read) => answeredIn(read, actor));

      dropStoredAsks(id);
      fed(id, gated, 'awaiting approval');
      await openedPart(page, gated);
      await expectVisible(asked, `with the approval taken back, ${gated} asks its questions again`);
      await opensAt(gate);
      await answer(page, asked);
      await openSendBack(gate);
      await gate.getByRole('textbox', { name: 'What to change' }).fill(ASKING.objection);
      const sendBack = gate.getByRole('button', { name: 'Send it back', exact: true });
      const [sent] = await Promise.all([page.waitForResponse(posted('retry'), { timeout: WAIT_MS }), sendBack.click()]);
      if (sent.status() !== 202)
        throw new Refused(`the api takes the send-back with its answers — it answered ${sent.status()}: ${await sent.text()}`);
      const back = askIn(`retry-${gated}-2`);
      const told = ['Answers to your questions:', ...blocks, `Note: ${ASKING.objection}`, answeredBy(back.actor)];
      if (back.mode !== 'continue' || !back.actor || back.message !== told.join('\n\n'))
        throw new Refused(`the send-back carries the answers, the objection their note — it holds ${JSON.stringify(back)}`);
      await expectCount(gate, 0, 'and the gate is offered no more: it is sent back');
    } finally {
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(ASKING.id);
      fed(id, 'removed');
    }
    await expectCount(page.locator(`a[href="/runs/${id}"]`), 0, 'taken back and said on the feed: the run is gone from the list');
  },
} satisfies PageSpec;
