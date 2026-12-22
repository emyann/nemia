import fs from 'node:fs';
import type { Request } from 'playwright';
import { fed } from '../board.ts';
import { expectNone, expectVisible, idle, Refused } from '../checks.ts';
import { attachedFiles, NEIGHBOUR, SAYING } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { store, taskJournalWritten, taskJournalAppended, taskJournalOf } from '../world.ts';

/** The run whose reads are counted, its step that moves, and the steps that do not. */
const RUN = NEIGHBOUR.id;
const MOVES = SAYING.step;
const STILL = NEIGHBOUR.steps.filter((step) => step !== MOVES);

export default {
  /**
   * What the run's page reads, and when: on its load the run object, its lines and its timeline, and no step it has not opened (the
   * step that waits on you apart); pressing a step's row reads that step and its givers; on a feed event about one
   * step, the object again and, its stamp having moved, the timeline and that step's tries and told — nothing of the steps that did not
   * move — and the lines never again. NEIGHBOUR's draft, whose session runs, is settled by hand as the runtime journals it, and
   * said on the feed; the
   * page takes it back, draft's task journal, the engine's feed and its run file as seeded, and says draft runs again.
   */
  name: 'run-reads',
  route: `/runs/${RUN}`,
  expect: async (page) => {
    const taskId = `${RUN}-${MOVES}`;
    const seeded = taskJournalOf(store!, taskId);
    const { run: runFile } = attachedFiles(store!, `ae/${taskId}/1`);
    const listed = fs.readFileSync(runFile, 'utf8');

    const asked: string[] = [];
    const heard = (request: Request) => {
      const url = new URL(request.url());
      if (request.method() === 'GET' && url.pathname.startsWith(`/api/runs/${RUN}`))
        asked.push(`${url.pathname}${url.searchParams.has('include') ? `#${url.searchParams.get('include')}` : ''}`);
    };
    const object = `/api/runs/${RUN}`;
    const lines = `/api/runs/${RUN}/record#lines`;
    const timeline = `/api/runs/${RUN}/record#timeline`;
    const served = (await (await page.request.get(new URL(object, page.url()).href)).json()) as {
      status: { waitingOnYou: string[] };
      spec: { steps: Array<{ name: string; after: string[] }> };
    };
    const waiting = served.status.waitingOnYou;
    const givers = served.spec.steps.find((step) => step.name === MOVES)?.after ?? [];
    const sub = (step: string, what: 'tries' | 'told') => `/api/runs/${RUN}/steps/${step}#${what === 'tries' ? 'tries,artifacts' : what}`;
    page.on('request', heard);
    try {
      await page.reload({ waitUntil: 'load' });
      await expectVisible(page.locator(`#step-${MOVES}`), `the run's page draws ${MOVES}'s row in its ledger`);
      await idle(page);
      const loaded = [...asked];
      for (const read of [object, lines, timeline]) {
        if (!loaded.includes(read)) throw new Refused(`the page reads ${read} as it loads — it read ${loaded.join(', ')}`);
      }
      const unopened = NEIGHBOUR.steps.filter((step) => !waiting.includes(step)).flatMap((step) => [sub(step, 'tries'), sub(step, 'told')]);
      const early = loaded.filter((read) => unopened.includes(read));
      if (early.length) throw new Refused(`the page reads no step it has not opened as it loads — it read ${early.join(', ')}`);

      const beforePress = asked.length;
      await page.locator(`#step-${MOVES}`).click();
      await expectNone(async () => {
        if (!page.url().includes(`bar=step`) || !decodeURIComponent(page.url()).includes(`step:${RUN}/${MOVES}`))
          return `pressing ${MOVES}'s row puts its bar in the address — it is ${page.url()}`;
        const pressed = asked.slice(beforePress);
        return pressed.includes(sub(MOVES, 'tries')) && pressed.includes(sub(MOVES, 'told'))
          ? null
          : `opening ${MOVES} reads its tries and told — it read ${pressed.join(', ') || 'nothing'}`;
      }, 'a step opened is read');
      await idle(page);
      const opened = asked.slice(beforePress).filter((read) => read.includes('/steps/'));
      const strays = opened.filter(
        (read) =>
          !read.startsWith(`/api/runs/${RUN}/steps/${MOVES}#`) && !givers.some((s) => read.startsWith(`/api/runs/${RUN}/steps/${s}#`)),
      );
      if (strays.length) throw new Refused(`opening ${MOVES} reads that step and its givers alone — it also read ${strays.join(', ')}`);

      const from = asked.length;
      const end = new Date().toISOString();
      const ended = [
        {
          kind: 'ended',
          at: end,
          attempt: 1,
          sessionId: `ae/${taskId}/1`,
          nativeId: SAYING.sessionId,
          observed: 'done',
          reason: 'harness',
        },
        { kind: 'settled', at: end, outcome: 'succeeded' },
      ];
      taskJournalAppended(store!, taskId, ended.map((event) => `${JSON.stringify(event)}\n`).join(''));
      fs.writeFileSync(runFile, JSON.stringify({ ...(JSON.parse(listed) as object), state: 'completed' }));
      fed(RUN, MOVES, 'succeeded');

      const moved = () => asked.slice(from);
      await expectNone(async () => {
        if ((await page.locator(`article#step-${MOVES}`).count()) === 0)
          throw new Refused(
            `${MOVES}'s part left the page while the timeline and its reads were read again: a step that moves never suspends the page`,
          );
        return moved().includes(sub(MOVES, 'tries')) && moved().includes(sub(MOVES, 'told'))
          ? null
          : `after the feed's line the page read ${moved().join(', ') || 'nothing'}`;
      }, 'a step that moved has its tries and told read again');
      await idle(page);
      const after = moved();
      if (!after.includes(object)) throw new Refused(`the feed's line reads the run object again — the page read ${after.join(', ')}`);
      if (!after.includes(timeline))
        throw new Refused(`a step that moved reads the run's timeline again — the page read ${after.join(', ')}`);
      const others = after.filter((read) => STILL.some((step) => read === sub(step, 'tries') || read === sub(step, 'told')));
      if (others.length)
        throw new Refused(`a step that did not move is not read again — after ${MOVES} moved the page read ${others.join(', ')}`);
      const linesRead = asked.filter((read) => read === lines).length;
      if (linesRead !== 1) throw new Refused(`the run's lines are read once over the page's life — they were read ${linesRead} times`);
    } finally {
      page.off('request', heard);
      taskJournalWritten(store!, taskId, seeded);
      fs.writeFileSync(runFile, listed);
      fed(RUN, MOVES, 'running');
    }
    await idle(page);
  },
} satisfies PageSpec;
