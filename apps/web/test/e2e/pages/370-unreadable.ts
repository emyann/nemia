import path from 'node:path';
import { fed, openRunsTab, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { DIAMOND } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store, taskJournalWritten, taskJournalAppended, taskJournalOf } from '../world.ts';

/** A text as a regular expression matches it, character for character. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A `measured` line whose usage no runtime wrote, as a person's or another program's edit leaves one. */
const MISWRITTEN = { kind: 'measured', at: new Date(0).toISOString(), attempt: 1, usage: { responses: 'three' } };

export default {
  /**
   * A task journal holding an entry no runtime wrote costs the runs that read it, never the list: the run whose session still works says,
   * on its row, where a row says what it does now, that its record reads and its task does not, and why in the runtime's words, and
   * every run is drawn still. Its card is bare, no step on its rail: the RunList names a run it cannot judge (`unjudged`) without its
   * steps. The run waiting on it is answered from the api's memo, since
   * nothing of its own moved and a hand edit writes no feed entry (the api's src/runs/unreadable.test.ts judges it afresh). The journal
   * is put back before the page ends, and said on the feed.
   */
  name: 'unreadable',
  route: '/runs',
  expect: async (page) => {
    const { running } = DIAMOND;
    const task = `${running.id}-implement`;
    const was = taskJournalOf(store!, task);
    const row = (id: string) => page.locator(`tr[data-run="${id}"]`);
    const runs = page.locator('[data-runs-page] [data-run]');
    await expectVisible(row(running.id), 'the running run is listed before its journal is touched');
    const listed = await runs.count();
    const finished = async () => {
      const rows = await (await openRunsTab(page, 'finished')).locator('[data-run]').count();
      await openRunsTab(page, 'in-flight');
      return rows;
    };
    const over = await finished();
    try {
      taskJournalAppended(store!, task, `${JSON.stringify(MISWRITTEN)}\n`);
      fed(running.id, 'implement', 'running');
      await expectVisible(
        row(running.id).locator('[data-now-unreadable]', {
          hasText: new RegExp(
            `^${escaped(`${running.id}'s record reads, but the journal of its task ${task} does not: ${task}'s journal, entry 5 is a`)} \`measured\` event`,
          ),
        }),
        "the running run's row says its record reads and its task does not, in the runtime's words",
      );
      await expectCount(
        row(running.id).locator('[data-run-steps] [data-state]'),
        0,
        'its card is bare: the RunList names a run it cannot judge without its steps, so the rail draws none of them',
      );
      await expectCount(runs, listed, 'every run of the store is drawn still');
      const still = await finished();
      if (still !== over) throw new Refused(`and every finished one on its own tab — ${still} of ${over}`);
      const said = await page.locator('[data-run][data-unreadable]').count();
      if (said < 1 || said > 2)
        throw new Refused(`only the run whose task does not read, and the run waiting on it, may say so — ${said} runs say so`);
      await idle(page);
      await photograph(row(running.id), path.join(OUT, `unreadable-row-${await themeOf(page)}.png`));
    } finally {
      taskJournalWritten(store!, task, was);
      fed(running.id, 'implement', 'running');
    }
    await expectVisible(row(running.id).locator('[data-state="working"]'), 'put back: its step is at work again');
  },
} satisfies PageSpec;
