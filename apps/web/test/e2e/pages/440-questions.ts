import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { actorWords, type Actor } from 'objects';
import { fed, photograph, readCloseout, themeOf, stepBar, isRunAction, openedPart } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { ASKED } from '../seed.ts';
import { dropStoredRun, OUT, store, storedAsks, storeRecord, keptSteps, taskJournalDropped, taskJournalWritten } from '../world.ts';

/**
 * A run of two steps that ask a person questions as data, written for this page's visit and taken back before it ends: `design` signed off
 * done asking one that takes several and recommends two, `spec` signed off blocked asking two — one that takes a single answer and
 * recommends one, one that takes several and recommends none.
 */
const QUESTIONS = {
  id: 'answer-by-choosing-e2e',
  title: 'Answer by choosing',
  needs: 'Two questions before the spec is cut.',
  cut: {
    title: 'How is the card cut?',
    body: 'It is **big**: the shape, the board and the terminal.',
    options: [
      { label: 'Shape first', meaning: 'The shape and the board now, the terminal later.' },
      { label: 'All at once', meaning: 'One card, three times the review.' },
    ],
    recommended: 'Shape first',
    multiple: false,
  },
  where: {
    title: 'Where do the answers go?',
    body: 'Either, or both.',
    options: [
      { label: 'Into the retry', meaning: 'The next try is told them.' },
      { label: 'With the approval', meaning: 'A gate carries them.' },
    ],
    recommended: null,
    multiple: true,
  },
  done: {
    title: 'Where are they shown?',
    body: 'Any of them, or all.',
    options: [
      { label: 'The board', meaning: 'Under Decide, as choices.' },
      { label: 'The terminal', meaning: 'Numbered, at the terminal.' },
      { label: 'The feed', meaning: 'A line of their own.' },
    ],
    recommended: ['The board', 'The terminal'],
    multiple: true,
  },
} as const;

/** The repository the run says it is of: none on disk. */
const REPO_SAID = '/code/hkb-v2';

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/**
 * Writes the run, its folder and its two tasks into the store at `root`, each task ended once with the closeout it gave, flat as a
 * harness writes it; answers every path written, to take back, its record and asks, the keyspace's, taken back by `dropStoredRun`.
 */
function writeRun(root: string) {
  const { id } = QUESTIONS;
  const now = Date.now();
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const dir = path.join(root, 'workflow-questions');
  const schema = { type: 'object', properties: { open: ASKED }, required: ['open'], additionalProperties: false };
  const task = (step: string) => `${id}-${step}`;
  const ran = (step: string, began: number, closeout: object) =>
    taskJournalWritten(
      root,
      task(step),
      [
        { kind: 'filed', at: ago(began), brief: `Do ${step}.`, cwd: REPO_SAID, maxAttempts: 1, harness: 'claude' },
        { kind: 'starting', at: ago(began - 0.1), attempt: 1 },
        { kind: 'spawned', at: ago(began - 0.1), attempt: 1 },
        { kind: 'ended', at: ago(began - 2), attempt: 1, sessionId: `ae/${id}-${step}/1`, observed: 'done', reason: 'harness', closeout },
        { kind: 'settled', at: ago(began - 2), outcome: 'succeeded' },
      ]
        .map((line) => `${JSON.stringify(line)}\n`)
        .join(''),
    );
  ran('design', 9, { outcome: 'done', summary: 'The design, one question left open.', needs: null, artifacts: [], open: [QUESTIONS.done] });
  ran('spec', 6, {
    outcome: 'blocked',
    summary: 'Half the spec.',
    needs: QUESTIONS.needs,
    artifacts: [],
    open: [QUESTIONS.cut, QUESTIONS.where],
  });

  const steps = [
    { name: 'design', after: [] },
    { name: 'spec', after: ['design'] },
  ];
  for (const step of steps) {
    const after = step.after.length ? `after: ${step.after.join(', ')}\n` : '';
    write(
      path.join(dir, `${step.name}.md`),
      `---\nkind: step\nplace: git\nharness: claude\n${after}output: open.schema.json\n---\nDo ${step.name}.\n`,
    );
  }
  write(
    path.join(dir, 'open.schema.json'),
    `${JSON.stringify({ ...schema, properties: { open: { 'x-shape': 'questions', description: ASKED.description } } }, null, 2)}\n`,
  );
  storeRecord(
    id,
    JSON.stringify(
      {
        id,
        repo: REPO_SAID,
        workspace: REPO_SAID,
        baseRef: '19c9365',
        branch: 'main',
        isolate: true,
        brief: `${QUESTIONS.title}\n\nA run written by the questions page of npm run e2e, and taken back when it leaves.`,
        workflowDir: dir,
        stepsFiles: keptSteps(
          steps.map((step) => ({
            ...step,
            body: `Do ${step.name}.`,
            harness: 'claude',
            output: { file: 'open.schema.json', schema },
          })),
        ),
        createdAt: ago(10),
        steps: Object.fromEntries(steps.map((step) => [step.name, { taskId: `${id}-${step.name}` }])),
      },
      null,
      2,
    ),
  );
  return { files: [dir, path.join(root, 'runs', id)], tasks: [task('design'), task('spec')] } satisfies {
    files: string[];
    tasks: string[];
  };
}

/** Every option of the form's questions that is chosen: none until the person chooses. */
const chosen = (form: ReturnType<Page['locator']>) => form.locator('fieldset[data-question] input:checked');

/** The labels chosen on the question titled `title`: the options' tiles selected, by the label each names. */
const chosenOn = (form: ReturnType<Page['locator']>, title: string) =>
  form
    .locator(`fieldset[data-question="${title}"] label[data-option][data-selected]`)
    .evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-option') ?? '')) satisfies Promise<string[]>;

export default {
  /**
   * A run whose steps ask questions as data. A done step's are drawn read-only in what its part gave, each option it recommends marked. A
   * blocked step's are a form in what its part asks of you: a tile for each answer, radio tiles where it takes one and check tiles where
   * several, Something else and None of these after them, no box for words, nothing chosen, and `Answer and continue` held until each
   * question has an answer. `Use recommended` chooses the one recommended and leaves the question without one as it was;
   * there a tile ticked, then None of these taken, which takes the tile back and opens a box for why that may stay empty, the answers go
   * to the api, which writes them as the next try's message, in the package's words, None of these among them. The page leaves the run
   * before it takes it back, so no poll asks for a run that is gone.
   */
  name: 'questions',
  route: '/runs',
  expect: async (page) => {
    const written = writeRun(store!);
    const { id, cut, where, done } = QUESTIONS;
    try {
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const theme = await themeOf(page);

      await page.locator(`section[aria-label="The run's steps as a graph"] button[data-tile="design"]`).dispatchEvent('click');
      const inspector = stepBar(page, id, 'design');
      await readCloseout(inspector.locator('[data-part-gave]'), 'open', async (read) => {
        const asked = read.locator('section[data-questions="open"]');
        await expectVisible(asked.locator(`div[data-question="${done.title}"]`), "design's question is drawn under its field, read-only");
        for (const label of done.recommended)
          await expectVisible(
            asked.locator(`li[data-option="${label}"] [data-tile-note]`, { hasText: 'Its pick' }),
            `${label}, which it recommends, marked recommended`,
          );
        await expectCount(asked.locator('[data-tile-note]'), done.recommended.length, 'each label it recommends marked, and no other');
        await expectCount(asked.locator('input, textarea, button'), 0, 'with nothing to answer it with: design is done');
      });
      await settled(page);
      await photograph(inspector, path.join(OUT, `questions-asked-${theme}.png`));
      await inspector.getByRole('button', { name: 'Close', exact: true }).click();
      await expectCount(inspector, 0, "the inspector's Close closes it, and the page widens again");

      const row = (await openedPart(page, 'spec')).locator(`[data-part-asks] li[data-offer="answer"][data-questions][data-step="spec"]`);
      const form = row.getByRole('form', { name: 'Answer spec' });
      await expectVisible(form, 'spec, blocked, asks its questions as a form in what its part asks of you');
      await expectVisible(row.locator('[data-said]', { hasText: QUESTIONS.needs }), 'beside what it needs');
      await expectCount(
        form.locator(`fieldset[data-question="${cut.title}"] label[data-option] input[type="radio"]`),
        2,
        'a radio tile for each answer to one that takes one',
      );
      await expectCount(
        form.locator(`fieldset[data-question="${where.title}"] label[data-option] input[type="checkbox"]`),
        2,
        'a check tile for each answer to one that takes several',
      );
      await expectVisible(
        form.getByRole('radio', { name: new RegExp(`^b ${cut.options[1].label}`) }),
        'its second option named by b, the letter an answer at the terminal takes',
      );
      await expectCount(form.locator('[data-way]'), 4, 'Something else and None of these on each question');
      await expectCount(form.locator('[data-own]'), 0, 'no box for words until the person asks for one');
      await expectCount(chosen(form), 0, 'nothing is chosen until the person chooses');
      const send = form.getByRole('button', { name: 'Answer and continue' });
      if (await send.isEnabled())
        throw new Refused('Answer and continue is held while a question has no answer — it was enabled with none');

      await form.getByRole('button', { name: 'Use recommended' }).click();
      const cutChosen = await chosenOn(form, cut.title);
      const whereChosen = await chosenOn(form, where.title);
      if (cutChosen.join() !== cut.recommended || whereChosen.length !== 0)
        throw new Refused(
          `Use recommended chooses ${JSON.stringify(cut.recommended)} and leaves the question with no recommendation as it was — it chose ${JSON.stringify(cutChosen)} and ${JSON.stringify(whereChosen)}`,
        );
      if (await send.isEnabled()) throw new Refused(`Answer and continue is still held: "${where.title}" has no answer yet`);

      const whereField = form.locator(`fieldset[data-question="${where.title}"]`);
      await whereField.locator(`label[data-option="${where.options[0].label}"]`).click();
      await whereField.locator('[data-way="none"]').click();
      const whereAfter = await chosenOn(form, where.title);
      if (whereAfter.length !== 0)
        throw new Refused(`None of these takes back the options chosen on "${where.title}" — it left ${JSON.stringify(whereAfter)}`);
      await expectVisible(whereField.locator('[data-own] textarea'), 'None of these opens the box for why, which may stay empty');
      await expectVisible(form.locator('button[type="submit"]:enabled'), 'every question answered, Answer and continue is offered');
      await settled(page);
      await photograph(row, path.join(OUT, `questions-form-${theme}.png`));

      const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, id, `/steps/spec/retry`), {
          timeout: WAIT_MS,
        }),
        send.click(),
      ]);
      if (response.status() !== 202)
        throw new Refused(
          `the api takes the answers, through the board's proxy — it answered ${response.status()}: ${await response.text()}`,
        );
      const ask = JSON.parse(storedAsks(id)['retry-spec-2'] ?? '{}') as {
        mode?: string;
        message?: string;
        actor?: Actor;
      };
      const lines = [
        'Answers to your questions:',
        `1. ${cut.title}\n   Chose: ${cut.recommended} — ${cut.options[0].meaning}`,
        `2. ${where.title}\n   None of these: none of the options fits.`,
        `Answered by: ${ask.actor ? actorWords(ask.actor) : 'nobody'}`,
      ];
      if (ask.mode !== 'continue' || !ask.actor || ask.message !== lines.join('\n\n'))
        throw new Refused(
          `the answers are the next try's message, in the package's words — the run's ask retry-spec-2 holds ${JSON.stringify(ask)}`,
        );
      await expectVisible(
        (await openedPart(page, 'spec')).locator('[data-sent-ask="spec"] button:disabled'),
        "spec's part says its answers are sent",
      );
    } finally {
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(id);
      fed(QUESTIONS.id, 'removed');
    }
    await expectCount(page.locator(`a[href="/runs/${QUESTIONS.id}"]`), 0, 'taken back and said on the feed: the run is gone from the list');
  },
} satisfies PageSpec;
