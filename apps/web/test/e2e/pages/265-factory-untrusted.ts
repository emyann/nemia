import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { factoriesAnswered, openFold, photograph, themeOf, openedPart } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { FACTORIES, FAKE, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store, storeFactory, storedFactory } from '../world.ts';

/** The factory the page gives an untrusted place: one that names only a folder in the seed. */
const FACTORY = FACTORIES.bare;
/** Its settings. */
const SETTINGS = `/factories/${FACTORY}/settings`;
/** The run one of whose steps was denied calls, and its page. */
const RUN = `/runs/${FAKE.id}`;

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

export default {
  /**
   * A factory one of whose places no harness trusts. The page files the seeded run's repository, where a step was denied two calls, as
   * the place of a factory, which the seed's trust does not cover: the factory's settings say the place and the line that trusts it
   * as the api answers it, and the run's denied row names the place as the likely cause. Once the factory's harness file trusts the
   * place, neither says anything. The factory's file and its
   * harness file are put back.
   */
  name: 'factory-untrusted',
  route: SETTINGS,
  expect: async (page) => {
    const file = FACTORY;
    const config = path.join(store!, 'factories', FACTORY, 'harness', 'claude', '.claude.json');
    const place = path.join(store!, 'hkb-v2');
    const [filed, trusts] = [storedFactory(file), fs.existsSync(config) ? fs.readFileSync(config, 'utf8') : undefined];
    const caution = page.locator(`article[data-factory-settings="${FACTORY}"] [data-wait="untrusted"]`);
    const denied = page.locator(`aside[data-bar$="/${FAKE.refused}"] [data-fact="denied"]`);
    try {
      storeFactory(file, JSON.stringify({ volumes: worked([place]) }, null, 2));
      await visit(page, SETTINGS);
      const answered = await factoriesAnswered(page);
      const factory = answered.find((one) => one.name === FACTORY);
      if (factory?.untrusted.length !== 1 || factory.untrusted[0].place !== place)
        throw new Refused(`the api says ${place} is the one untrusted place of ${FACTORY} — ${JSON.stringify(factory?.untrusted)}`);
      const { trust } = factory.commands;
      await expectVisible(caution.locator(`[data-untrusted-place="${place}"]`), "the factory's settings say the place that is not trusted");
      await expectVisible(caution.getByText(factory.untrusted[0].withheld), 'and what is withheld there, in the words the api gave');
      await expectVisible(caution.getByRole('button', { name: 'Trust' }), 'with Trust, which trusts it');
      await settled(page);
      await photograph(page, path.join(OUT, `factory-untrusted-settings-${await themeOf(page)}.png`), { fullPage: true });

      await visit(page, RUN);
      await openFold(await openedPart(page, FAKE.refused), 'detail');
      const cause = denied.locator(`[data-denied-cause="${FACTORY}"]`);
      await expectVisible(cause.getByText(place), `${FAKE.refused}'s denied row names the untrusted place as the likely cause`);
      await expectTexts(cause.locator('code'), [trust], 'with the line that trusts it');
      await cause.scrollIntoViewIfNeeded();
      await settled(page);
      await photograph(page, path.join(OUT, `factory-untrusted-denied-${await themeOf(page)}.png`));

      const held = JSON.parse(trusts ?? '{"projects":{}}') as { projects: Record<string, unknown> };
      fs.mkdirSync(path.dirname(config), { recursive: true });
      fs.writeFileSync(config, JSON.stringify({ projects: { ...held.projects, [place]: { hasTrustDialogAccepted: true } } }, null, 2));
      await visit(page, SETTINGS);
      await expectVisible(page.locator(`article[data-factory-settings="${FACTORY}"]`), "trusted, the factory's settings are drawn");
      await expectCount(page.locator('[data-wait="untrusted"]'), 0, 'and its settings say no place is untrusted');
      await visit(page, RUN);
      await openFold(await openedPart(page, FAKE.refused), 'detail');
      await expectVisible(denied.locator('[data-denied]'), `${FAKE.refused}'s denied row still names its calls`);
      await expectCount(page.locator('[data-denied-cause]'), 0, 'and names no cause');
    } finally {
      storeFactory(file, filed);
      if (trusts === undefined) fs.rmSync(config, { force: true });
      else fs.writeFileSync(config, trusts);
    }
  },
} satisfies PageSpec;
