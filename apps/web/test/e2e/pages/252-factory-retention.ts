import type { Page } from 'playwright';
import { type FactoryStorage, keptDaysWords, type Retention } from 'objects';
import { WAIT_MS, expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, storeFactory } from '../world.ts';

/** The factory the page files for itself, which has no run. */
const FACTORY = 'keeper';

/** How long the api says the factory keeps its transcripts, read apart from the page. */
const transcriptsKept = async (page: Page) => {
  const read = (path: string) => fetch(path).then((answer) => answer.json());
  const factory = (await page.evaluate(read, `/api/factories/${FACTORY}?include=storage`)) as { status: { storage: FactoryStorage } };
  return factory.status.storage.retention.transcripts;
};

/** Opens the dialog from the Disk part, puts Transcripts to `choice`, reads the count, saves, and reads it back by the api and the page. */
async function saved(page: Page, choice: 'Server' | 'Never', by: Retention['transcripts']['by']) {
  await settled(page);
  await page.getByRole('button', { name: 'Change how long folders are kept' }).click();
  const box = page.getByRole('dialog');
  await box.locator('[data-retention-clock="transcripts"]').getByRole('radio', { name: choice }).click();
  await expectVisible(box.getByText('No run is past these days.'), 'what is past the new days is counted before Save');
  await box.getByRole('button', { name: 'Save', exact: true }).click({ timeout: WAIT_MS });
  await expectCount(page.locator('[data-form-box]'), 0, 'the dialog closes once the days are set');
  await idle(page);
  const kept = await transcriptsKept(page);
  if (kept.by !== by) throw new Refused(`the api keeps transcripts by the ${by}'s days: it says ${JSON.stringify(kept)}`);
  await expectVisible(
    page.locator('[data-disk="kept"]').getByText(`Transcripts ${keptDaysWords(kept.days)} · set by ${by}`),
    'the Disk part says what the api keeps',
  );
  return kept.days;
}

export default {
  /**
   * How long a factory keeps its finished runs' transcripts, set from the Disk part of its settings: to never, its count read before Save
   * and the days read back by the api, then back to the server's. The factory is dropped after.
   */
  name: 'factory-retention',
  route: '/',
  expect: async (page) => {
    storeFactory(FACTORY, `${JSON.stringify({ volumes: [], instruction: { store: true } }, null, 2)}\n`);
    try {
      await page.goto(new URL(`/factories/${FACTORY}/settings`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const days = await saved(page, 'Never', 'factory');
      if (days !== null) throw new Refused(`Never keeps transcripts with no date: the api says ${days} days`);
      await saved(page, 'Server', 'server');
    } finally {
      dropStoredFactory(FACTORY);
    }
  },
} satisfies PageSpec;
