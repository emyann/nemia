import path from 'node:path';
import type { Run, RunConditionWrite } from 'objects';
import { fed, isRunAction, passTaken, photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import type { Page } from 'playwright';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, keptStepsAt, OUT, runPass, store, storeRecord, taskJournalDropped, taskJournalWritten } from '../world.ts';

/** The run the page writes: one step that waits on a condition, and starts no session. */
const RUN = { id: 'label-the-change-e2e14', step: 'ready', condition: 'labelled' } as const;

/** What the condition's writer says: no label matches, and the one way out, a label to choose and the check again. */
const FIX = 'Label it and check again';
const UNLABELLED: RunConditionWrite = {
  status: 'False',
  try: 1,
  message: 'This run has no label that says what kind of work it is.',
  remedies: [
    {
      name: FIX,
      acts: [
        { command: 'label', args: { resource: { value: `runs/${RUN.id}` }, labels: { choice: ['work=feature', 'work=fix'] } } },
        { command: 'retry', args: { runId: { value: RUN.id }, step: { value: RUN.step }, mode: { value: 'recheck' } } },
      ],
    },
  ],
};

/** The run written into the store, not begun. */
const planted = () =>
  storeRecord(
    RUN.id,
    JSON.stringify({
      id: RUN.id,
      repo: store!,
      workspace: store!,
      baseRef: '19c9365',
      branch: 'main',
      isolate: false,
      brief: 'Label the change',
      workflowDir: '/code/hkb-v2/workflows/label',
      stepsFiles: keptStepsAt(store!, [
        {
          name: RUN.step,
          after: [],
          kind: 'wait',
          waitsFor: [RUN.condition],
          checks: [{ name: RUN.condition, condition: RUN.condition, run: null, after: [] }],
          body: '',
        },
      ]),
      createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      steps: { [RUN.step]: { taskId: null } },
    }),
  );

/** The run as the api serves it. */
const read = async (page: Page) => (await (await page.request.get(new URL(`/api/runs/${RUN.id}`, page.url()).href)).json()) as Run;

/** The task the step's first check is, whose refusal the page writes: no daemon is here to run it. */
const CHECK = `${RUN.id}-${RUN.step}-check-${RUN.condition}`;

/** The check refused, as its task's journal holds it, since its condition is False. */
function refused() {
  const at = new Date().toISOString();
  const journal = [
    { kind: 'filed', at, brief: 'condition', cwd: store, maxAttempts: 1, harness: 'check' },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'spawned', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: `ae/${CHECK}/1`, observed: 'failed', reason: 'harness', exitCode: 1 },
    { kind: 'settled', at, outcome: 'failed' },
  ];
  taskJournalWritten(store!, CHECK, journal.map((line) => `${JSON.stringify(line)}\n`).join(''));
}

export default {
  /**
   * A stopped step mended by one press: a run whose step waits on a condition written False, since the run has no label that says what kind
   * it is, with the way out the writer gave. The step's part shows the words and the fix, its press waiting for the label. One is picked
   * and the fix pressed once: the label is set, then the check asked again, each by its own request, and no other. A pass over the run
   * then puts the step on a new try, and the first try keeps what it was offered, with no press. The run is then taken back.
   */
  name: 'press-a-fix',
  route: '/runs',
  expect: async (page) => {
    const goTo = async (to: string) => {
      await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
      await idle(page);
    };
    const sent: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (request.method() === 'POST' && pathname.includes(`/runs/${RUN.id}/`)) sent.push(pathname.split(`/runs/${RUN.id}/`)[1] ?? '');
    });
    try {
      planted();
      runPass(RUN.id);
      const { namespace } = (await read(page)).metadata;
      const at = `/api/namespaces/${namespace}/runs/${RUN.id}/steps/${RUN.step}/conditions/${RUN.condition}`;
      const said = await page.request.put(new URL(at, page.url()).href, { data: UNLABELLED });
      if (!said.ok()) throw new Refused(`the condition is written False — the api answered ${said.status()}: ${await said.text()}`);
      refused();
      runPass(RUN.id);
      await passTaken(page);
      fed(RUN.id, RUN.step, 'failed');

      await goTo(`/runs/${RUN.id}/steps/${RUN.step}`);
      const fix = page.locator(`[data-fixes="${RUN.step}"] [data-fix-of="${FIX}"]`);
      await expectVisible(page.locator('[data-blocked="pressed"]').getByText(UNLABELLED.message), 'the step says why it stopped');
      const press = fix.locator('[data-fix-press]');
      await expectVisible(press, 'its fix is there to press');
      if (await press.isEnabled()) throw new Refused('the press waits for the label — it was enabled with none picked');
      await settled(page);
      await photograph(page.locator(`[data-fixes="${RUN.step}"]`), path.join(OUT, `press-a-fix-${await themeOf(page)}.png`));

      await fix.getByRole('button', { name: /Labels/ }).click();
      await page.getByRole('option', { name: 'work=fix' }).click();
      await expectVisible(fix.getByText(`nemia label runs/${RUN.id} work=fix`), 'the command says the label picked');
      const again = (r: { url: () => string }) => isRunAction(new URL(r.url()).pathname, RUN.id, `/steps/${RUN.step}/retry`);
      const [answer] = await Promise.all([page.waitForResponse(again, { timeout: WAIT_MS }), press.click()]);
      if (!answer.ok()) throw new Refused(`the api takes the check again — it answered ${answer.status()}: ${await answer.text()}`);
      const asked = ['labels', `steps/${RUN.step}/retry`];
      if (sent.join() !== asked.join()) throw new Refused(`one press sends ${asked.join(', then ')} — it sent ${sent.join(', then ')}`);

      runPass(RUN.id);
      const after = await read(page);
      if (after.metadata.labels?.work !== 'fix')
        throw new Refused(`the run holds the label picked — it holds ${JSON.stringify(after.metadata.labels)}`);
      const now = after.status.steps[0]?.current?.try;
      if (now !== 2) throw new Refused(`the check runs again as try 2 — the step is on try ${now}`);

      await goTo(`/runs/${RUN.id}/steps/${RUN.step}?try=${RUN.step}:1`);
      const record = page.locator('[data-blocked="record"]');
      await expectVisible(record.getByText(FIX), 'the first try keeps what it was offered');
      if ((await page.locator('[data-fix-press]').count()) > 0) throw new Refused('an earlier try holds no press');
      await goTo('/runs');
    } finally {
      dropStoredRun(RUN.id);
      await passTaken(page);
      taskJournalDropped(store!, CHECK);
      fed(RUN.id, 'gone');
    }
  },
} satisfies PageSpec;
