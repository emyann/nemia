import type { Page } from 'playwright';
import { sidebarPlaceLitOf, sidebarPlaceOf } from '../board.ts';
import { expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

/** The factory the page opens. */
const FACTORY = FACTORIES.hiring.name;

/** Waits for the address to be `pathname` with exactly the search `want`, refusing past the wait. */
async function expectAt(page: Page, pathname: string, want: Record<string, string>, assertion: string) {
  const holds = (url: URL) =>
    url.pathname === pathname &&
    [...url.searchParams].length === Object.keys(want).length &&
    Object.entries(want).every(([key, value]) => url.searchParams.get(key) === value);
  await page.waitForURL(holds, { timeout: WAIT_MS }).catch(() => undefined);
  if (!holds(new URL(page.url()))) throw new Refused(`${assertion}: the address is ${page.url()}`);
}

/** The read of `view` the page asks for, as it is answered: its days from and to. */
const statsRead = (page: Page, view: 'overview' | 'steps') =>
  page
    .waitForResponse(
      (response) => {
        const url = new URL(response.url());
        return url.pathname === '/api/stats' && url.searchParams.get('view') === view && url.searchParams.get('ofFactory') === FACTORY;
      },
      { timeout: 30_000 },
    )
    .catch(() => undefined);

/** How many UTC days a read holds, both ends included. */
const daysOf = (url: string) => {
  const { searchParams } = new URL(url);
  return (Date.parse(`${searchParams.get('to')}T00:00:00Z`) - Date.parse(`${searchParams.get('from')}T00:00:00Z`)) / 86_400_000 + 1;
};

export default {
  /**
   * A factory's Stats page opens from its place in the sidebar, on the Overview and a week, with nothing in the address: it asks the
   * overview alone for seven UTC days. The Month button keeps `?range=30` in the address and asks again for thirty days; the Steps tab
   * keeps the range and asks the steps view for the same thirty days, and draws; Overview again drops the tab and keeps the range.
   * Ask Nemia opens her chat with the factory and the thirty days in the composer and sends nothing, and at 360 pixels the composer
   * stays in the window and the page does not scroll sideways.
   */
  name: 'factory-stats',
  route: `/factories/${FACTORY}/runs`,
  expect: async (page) => {
    const first = statsRead(page, 'overview');
    await sidebarPlaceOf(page, 'Stats').click();
    await expectAt(page, `/factories/${FACTORY}/stats`, {}, "the sidebar's Stats opens the page with nothing in the address");
    await expectVisible(sidebarPlaceOf(page, 'Stats').and(sidebarPlaceLitOf(page)), "the factory's Stats is lit");
    const week = await first;
    if (week === undefined || !week.ok() || daysOf(week.url()) !== 7)
      throw new Refused(`the overview asks for a week, answered: ${week?.status()} ${week?.url()}`);
    await expectVisible(page.locator('[data-stats-overview]:not([data-stats-overview="reading"])'), 'the Overview draws');
    await idle(page);

    const month = statsRead(page, 'overview');
    await page.locator('[aria-label="Range"]').getByText('Month').click();
    await expectAt(page, `/factories/${FACTORY}/stats`, { range: '30' }, 'Month keeps the range in the address');
    const monthRead = await month;
    if (monthRead === undefined || !monthRead.ok() || daysOf(monthRead.url()) !== 30)
      throw new Refused(`Month asks for 30 days: ${monthRead?.url()}`);

    const steps = statsRead(page, 'steps');
    await page.getByRole('tab', { name: 'Steps' }).click();
    await expectAt(page, `/factories/${FACTORY}/stats`, { tab: 'steps', range: '30' }, 'Steps keeps the range and names the tab');
    const stepsRead = await steps;
    if (stepsRead === undefined || !stepsRead.ok() || daysOf(stepsRead.url()) !== 30)
      throw new Refused(`Steps asks for 30 days: ${stepsRead?.url()}`);
    await expectVisible(page.locator('[data-stats-steps-tab]:not([data-stats-steps-tab="reading"])'), 'the Steps tab draws');

    await page.getByRole('tab', { name: 'Overview' }).click();
    await expectAt(page, `/factories/${FACTORY}/stats`, { range: '30' }, 'Overview drops the tab and keeps the range');
    await expectVisible(page.locator('[data-stats-overview]:not([data-stats-overview="reading"])'), 'the Overview draws again');

    const sent: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/nemia/chat/send') sent.push(request.url());
    });
    await page.locator('[data-stats-panel]').getByRole('button', { name: 'Ask Nemia' }).click();
    const composer = page.locator('[data-chat-panel] textarea');
    await expectVisible(composer, 'Ask Nemia opens her chat');
    const words = await composer.inputValue();
    if (!words.includes(`In the factory ${FACTORY}, from `) || !/from \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d: /.test(words))
      throw new Refused(`her composer holds the factory and the two days: ${words}`);
    if (sent.length > 0) throw new Refused('the press sends nothing: the words wait for the person');

    await page.setViewportSize({ width: 360, height: 780 });
    await expectVisible(composer, 'at 360 pixels her chat is still shown');
    const inside = () => {
      const field = document.querySelector('[data-chat-panel] textarea')?.getBoundingClientRect();
      return field !== undefined && field.left >= 0 && field.right <= innerWidth && field.bottom <= innerHeight;
    };
    await page.waitForFunction(inside, undefined, { timeout: WAIT_MS }).catch(() => undefined);
    if (!(await page.evaluate(inside))) throw new Refused('at 360 pixels the composer is inside the window');
    if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth))
      throw new Refused('at 360 pixels the page does not scroll sideways');
  },
} satisfies PageSpec;
