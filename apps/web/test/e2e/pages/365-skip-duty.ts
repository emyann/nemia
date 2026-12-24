import path from 'node:path';
import { fed, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { UNMERGED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, storeDutiesAsked, storedDuties, storedRecord, storedRuns, storeRecord, takeBackRuns } from '../world.ts';

/** The run the page writes, UNMERGED's record under an id of its own, and what it owes. */
const OWES = { id: 'owes-its-teardown-e2e36', skipped: 'preview-gone', kept: 'database-dropped' } as const;

export default {
  /**
   * A late duty skipped on the board, as `nemia condition <run> <duty> --status True` skips it (`PUT
   * /api/namespaces/:namespace/runs/:name/conditions/:condition`): an ended run that owes two teardown duties no program holds any more,
   * written for the visit and taken back after. Its page says its result, then both duties; Skip asks, and skips nothing until the
   * second press; then its row leaves, the other stays, and the store holds the one as done and the other as asked.
   */
  name: 'skip-duty',
  route: '/runs',
  expect: async (page) => {
    const { id, skipped, kept } = OWES;
    const before = storedRuns();
    const theme = await themeOf(page);
    const holds = (want: Record<string, string>, when: string) => {
      const marks = storedDuties(id);
      if (Object.entries(want).some(([name, mark]) => marks[name] !== mark))
        throw new Refused(`${when}: the store holds ${JSON.stringify(marks)}, not ${JSON.stringify(want)}`);
    };
    try {
      storeRecord(id, JSON.stringify({ ...storedRecord(UNMERGED.id), id }));
      storeDutiesAsked(id, [skipped, kept]);
      fed(id, 'implement', 'done');

      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const owes = page.locator('[data-run-owes]');
      const row = (name: string) => owes.locator('[data-owes]', { hasText: name });
      await expectVisible(page.locator('[data-run-header] [data-run-state]'), "the run's result is said");
      for (const name of [skipped, kept]) await expectVisible(row(name), `beside it, that it owes ${name}`);
      await settled(page);
      await photograph(page, path.join(OUT, `skip-duty-owes-${theme}.png`), { fullPage: true });

      await owes.getByRole('button', { name: `Skip ${skipped}…` }).click();
      const question = owes.getByRole('group', { name: `Skip ${skipped}?` });
      await expectVisible(question, 'the first press asks');
      holds({ [skipped]: 'asked', [kept]: 'asked' }, 'the first press skips nothing');

      await question.getByRole('button', { name: 'Skip', exact: true }).click();
      await expectCount(row(skipped), 0, 'the second press skips it, and its row leaves');
      await expectVisible(row(kept), 'the other duty stays');
      await expectCount(owes.locator('[data-skip-refused]'), 0, 'with no refusal said');
      holds({ [skipped]: 'done', [kept]: 'asked' }, 'the skip is written');
      await settled(page);
      await photograph(page, path.join(OUT, `skip-duty-skipped-${theme}.png`), { fullPage: true });
    } finally {
      takeBackRuns(before);
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
    }
  },
} satisfies PageSpec;
