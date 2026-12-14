import fs from 'node:fs';
import path from 'node:path';
import { cancelledAt, nextVisit, photograph, themeOf, isRunStart, trailLevel } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { checkoutIn, DIAMOND, DIAMOND_RUNS, FACTORIES, FAKE, REVIEWER, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, runsHeld, store, storeFactory, storedFactory } from '../world.ts';

const { hiring } = FACTORIES;
/** The checkout's `dev` read in FACTORIES' `hiring`, the one factory on the checkout: the default one works on no repository. */
const IN = `?factory=${hiring.name}`;

/** The factory's path, where the page's old address is sent. */
const AT = `/factories/${hiring.name}`;

export default {
  /**
   * A workflow's page, the checkout's `dev`, read in FACTORIES' `hiring`, the factory on the checkout, made to offer it with no hire: its
   * description and its body, folded to three lines; its shape drawn whole by GraphMark, behind an (i) that opens the legend; its steps a
   * row each in the order a run runs them — the step linked to its page, its agent linked — and no list of runs. Start run opens the
   * side sheet's start with the workflow picked: it enables Start once there is a brief — `hiring` hiring for it the agents that let
   * `dev` start, taken back after — and offers to wait on every run on its repository, each by where it stands: a run waiting on a run
   * called off has filed nothing, and never will without you, so it is not finished. Start is not pressed here, as a run started would be
   * on every page visited after this one; in a page of its own, whose one refusal is the point, a start that waits on a run called off
   * is refused in `afterRefusal`'s words beside the form, and nothing is written. Each step's page opens from its row. The repository's
   * has no Build nor Remove; a folder the loader refuses shows its refusal and its description, with no shape and no start; and one of
   * yours has Build and Remove.
   */
  name: 'workflow',
  route: `/workflows/repo/${WORKFLOWS.good.name}${IN}`,
  expect: async (page) => {
    const { good, broken, yours } = WORKFLOWS;
    const factoryName = hiring.name;
    const factoryText = storedFactory(factoryName);
    const reviewerFile = path.join(store!, 'checkout', 'workflows', 'agents', `${REVIEWER}.md`);
    const takeBack = checkoutIn(store!, [good.name, broken.name]);
    try {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('h1', { hasText: new RegExp(`^${good.name}$`) }), `the page is ${good.name}'s`);
      await expectVisible(page.getByText(good.description, { exact: true }), 'the description');
      await expectVisible(page.locator('[data-body]').getByText(good.more, { exact: true }), 'and the body');
      await expectCount(page.getByRole('region', { name: 'Runs' }), 0, 'with no list of runs: they are on the Runs page');
      await expectCount(page.getByRole('button', { name: /^(Build|Remove…)$/ }), 0, 'the repository’s has neither Build nor Remove');

      const dev = page.locator(`article[aria-label="Workflow ${good.name}"]`);
      const rows = page.getByRole('list', { name: `Steps of ${good.name}` });
      const row = (step: string) => rows.locator(`[data-step-row="${step}"]`);
      await expectTexts(rows.locator('[data-step-cell] a'), good.steps, 'a row per step, in the order they run');
      for (const step of good.steps) {
        const href = await row(step).getByRole('link', { name: step, exact: true }).getAttribute('href');
        if (href !== `${AT}/workflows/repo/${good.name}/${step}`)
          throw new Refused(`${step}'s row links its page, ${AT}/workflows/repo/${good.name}/${step} — it goes to ${href}`);
      }
      await expectVisible(row('implement').locator(`a[data-agent-link="${good.agent.name}"]`), "implement's row links its agent");
      await expectVisible(row('review').locator('[data-agent-cell]', { hasText: '—' }), 'review, with no agent, says a dash');
      const shape = dev.getByRole('region', { name: 'Shape' });
      await expectCount(
        shape.locator('[data-graph-mark="workflow"] [data-node]'),
        good.steps.length,
        `the shape has a node per step (${good.steps.join(', ')})`,
      );
      await expectCount(dev.locator('.react-flow'), 0, 'and is no React Flow canvas');
      await expectVisible(shape.getByRole('button', { name: 'How to read the marks' }), 'the legend is behind its (i)');

      fs.writeFileSync(reviewerFile, '---\ndescription: Use this when a change needs reviewing.\n---\nYou review the change.\n');
      storeFactory(
        factoryName,
        JSON.stringify({ ...(JSON.parse(storedFactory(factoryName)) as object), hires: { [`${good.name}/review`]: REVIEWER } }, null, 2),
      );
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await page.getByRole('button', { name: 'Start run' }).click();
      await page.waitForURL((url) => url.searchParams.get('bar')?.startsWith(`start:${hiring.name}/repo:${good.name}`) === true, {
        timeout: WAIT_MS,
      });
      const brief = page.getByRole('textbox', { name: 'Start a run' });
      const start = page.getByRole('button', { name: 'Start', exact: true });
      await expectVisible(brief, `${good.name} has a box for the brief`);
      await expectVisible(start, `${good.name} has a Start button`);
      if (await start.isEnabled()) throw new Refused('Start is disabled while there is no brief — it was enabled with none');
      await brief.fill('Give the board a legend');
      if (!(await start.isEnabled())) throw new Refused('Start is enabled once a brief is written — it stayed disabled');

      const offered = page.locator('ul[aria-label="Runs to wait on"] li');
      for (const run of DIAMOND_RUNS)
        await expectVisible(
          offered.filter({ hasText: run.title }).locator(`input[type="checkbox"][value="${run.id}"]`),
          `${run.id} is offered, by its title`,
        );
      await expectVisible(
        page.locator(`ul[aria-label="Runs to wait on"] [data-run="${FAKE.id}"]`),
        `${FAKE.id}, on another repository, is offered too: any run may be waited on`,
      );
      for (const [run, standing] of [
        [DIAMOND.orphan, 'waiting'],
        [DIAMOND.cancelled, 'cancelled'],
        [DIAMOND.bottom, 'running'],
        [DIAMOND.running, 'running'],
        [DIAMOND.top, 'finished'],
      ] as const) {
        await expectVisible(
          offered.filter({ hasText: run.title }).locator('[data-standing]', { hasText: new RegExp(`^${standing}$`) }),
          `the picker says ${run.id} is ${standing}`,
        );
      }

      const before = runsHeld();
      const refused = await page.context().newPage();
      try {
        const { problems } = watch(refused);
        await refused.goto(page.url(), { waitUntil: 'load' });
        await idle(refused);
        const form = refused.locator('body');
        await form.getByRole('textbox', { name: 'Start a run' }).fill('Wait on a run that was called off');
        const pick = form.locator(`ul[aria-label="Runs to wait on"] input[type="checkbox"][value="${DIAMOND.cancelled.id}"]`);
        await expectVisible(pick, `${DIAMOND.cancelled.id} is offered to wait on`);
        await form.locator(`ul[aria-label="Runs to wait on"] li[data-run="${DIAMOND.cancelled.id}"] label`).click();
        if (!(await pick.isChecked())) throw new Refused(`${DIAMOND.cancelled.id} is ticked once its row is pressed — it was not`);
        const [answered] = await Promise.all([
          refused.waitForResponse((r) => r.request().method() === 'POST' && isRunStart(new URL(r.url()).pathname), { timeout: WAIT_MS }),
          form.getByRole('button', { name: 'Start', exact: true }).click(),
        ]);
        const { message: error } = (await answered.json()) as { message?: string };
        const sentence = `--after ${DIAMOND.cancelled.id}: ${DIAMOND.cancelled.id} was cancelled at ${cancelledAt()}, and a cancelled run never succeeds, so this run would wait for ever. Start it without --after ${DIAMOND.cancelled.id}.`;
        if (answered.status() !== 422 || error !== sentence) {
          throw new Refused(
            `the api refuses to wait on a run called off, in afterRefusal's words — it answered ${answered.status()}: ${JSON.stringify(error)}`,
          );
        }
        await expectVisible(form.locator('[data-refused]'), 'the refusal is shown beside the form, not swallowed');
        const shown = await form.locator('[data-refused] p.font-mono').textContent();
        if (shown !== error)
          throw new Refused(
            `the refusal beside the form is the package's sentence, verbatim — it shows ${JSON.stringify(shown)}, and the api said ${JSON.stringify(error)}`,
          );
        const after = runsHeld();
        if (JSON.stringify(after) !== JSON.stringify(before))
          throw new Refused(`nothing is written on a refusal — the store's runs went from ${before.length} held to ${after.length}`);
        await settled(refused);
        await photograph(refused, path.join(OUT, `start-refused-${await themeOf(refused)}.png`), { fullPage: true });
        await idle(refused);
        const expected = `request answered 422: POST ${answered.url()}`;
        const seen = problems();
        const others = seen.filter(
          (p) => p !== expected && !/^console error: Failed to load resource: the server responded with a status of 422\b/.test(p),
        );
        if (!seen.includes(expected) || others.length)
          throw new Refused(
            `the refused page saw its one refusal as the browser reports it (its answer, and the line Chromium writes to the console for one) and nothing else — it saw:\n    ${seen.join('\n    ')}`,
          );
      } finally {
        await refused.close();
      }

      await nextVisit(page, async (again) => {
        await again
          .getByRole('list', { name: `Steps of ${good.name}` })
          .getByRole('link', { name: 'review', exact: true })
          .click();
        await again.waitForURL(`**${AT}/workflows/repo/${good.name}/review`, { timeout: WAIT_MS });
        await expectVisible(again.locator('h1', { hasText: /^review$/ }), "a step's row opens the step's page");
        await trailLevel(again, good.name).click();
        await again.waitForURL((url) => url.pathname === `${AT}/workflows/repo/${good.name}`, { timeout: WAIT_MS });
        await idle(again);
      });

      await nextVisit(page, async (again) => {
        await again.goto(new URL(`/workflows/repo/${broken.name}${IN}`, again.url()).href, { waitUntil: 'load' });
        await idle(again);
        await expectVisible(again.getByText(broken.error), `a folder the loader refuses shows the refusal (${broken.error})`);
        await expectVisible(again.getByText('A reviewer whose after is misspelt.'), 'and its description');
        const bad = again.locator(`article[aria-label="Workflow ${broken.name}"]`);
        await expectCount(bad.getByRole('button', { name: 'Start', exact: true }), 0, 'it cannot start');
        await expectCount(bad.locator('textarea, [data-graph-mark]'), 0, 'and has no brief box and no shape');
        await expectCount(bad.getByRole('button', { name: 'Start run' }), 0, 'and no Start run');
        await photograph(again, path.join(OUT, `workflow-refused-${await themeOf(again)}.png`), { fullPage: true });

        await again.goto(new URL(`/workflows/user/${yours.name}`, again.url()).href, { waitUntil: 'load' });
        await idle(again);
        await expectVisible(
          again.locator('article').getByText('the user library', { exact: true }),
          `${yours.name}, under workflows/ in the store, is marked as the user library's`,
        );
        await expectCount(again.locator('[data-body]'), 0, 'one with no body shows none');
        await expectCount(again.locator('[data-graph-mark] [data-node]'), yours.steps.length, `${yours.name}'s shape has its one step`);
        await expectVisible(again.getByRole('button', { name: 'Build' }), 'one of yours has Build');
        await expectVisible(again.getByRole('button', { name: 'Remove…' }), 'and Remove');
        await expectCount(
          again.getByRole('button', { name: 'Start run' }),
          0,
          'with no factory there is no start: the default factory reads no repository, and the api refuses one there',
        );
        await expectVisible(again.locator('[data-starts-in-factory]'), 'it says a run starts in a factory that attaches it');
        await photograph(again, path.join(OUT, `workflow-yours-${await themeOf(again)}.png`), { fullPage: true });
        await again.setViewportSize({ width: 390, height: 844 });
        await again.goto(new URL(`/workflows/repo/${good.name}${IN}`, again.url()).href, { waitUntil: 'load' });
        await idle(again);
        await settled(again);
        await photograph(again, path.join(OUT, `workflow-phone-${await themeOf(again)}.png`), { fullPage: true });
      });
    } finally {
      fs.rmSync(reviewerFile, { force: true });
      storeFactory(factoryName, factoryText);
      takeBack();
    }
  },
} satisfies PageSpec;
