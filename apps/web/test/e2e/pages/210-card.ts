import {
  expectUncovered,
  expectFileKeys,
  expectInstant,
  expectRendered,
  expectSource,
  storeLineOf,
  litOf,
  trailLevel,
  scrollFrame,
  widthPast,
} from '../board.ts';
import { CARD_KEY_MEANINGS } from 'objects';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { CARDS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { storedCard } from '../world.ts';

export default {
  /**
   * A card's page: its title as the heading, and when it was created, as the board writes an instant; its body rendered — a heading,
   * a list, a table, a code block, a line of raw HTML shown as text, a link that opens in a new tab and a `javascript:` one that is
   * only its words — then its keys, each with what it means as `objects` says it, and Source: the file as written, frontmatter
   * included; then its Files tab, kept in the address (a press writes it, Back undoes it), and a 360 px window with nothing
   * scrolling sideways. It writes nothing: the inbox is as it was.
   */
  name: 'card',
  route: `/inbox/${CARDS.rich.name}`,
  expect: async (page) => {
    await expectVisible(storeLineOf(page, 'Waiting').and(litOf(page)), "the sidebar lights Waiting on a card's page of the store");
    const { rich } = CARDS;
    const before = storedCard(rich.name);
    await expectVisible(page.locator('h1', { hasText: rich.title }), `the page's heading is the card's title (${rich.title})`);
    await expectVisible(trailLevel(page, 'Inbox'), 'and its trail leads up to the Inbox');
    await expectVisible(trailLevel(page, rich.name), 'and ends at the card');
    const filed = page.locator('header time');
    await expectCount(filed, 1, 'the header says when the card was created, once');
    await expectInstant(filed, 'When the card was created: ', `when ${rich.name} was created`);
    await expectVisible(page.locator('header', { hasText: /Created \d/ }), 'after the word Created, a space between them');

    const file = page.locator('section[data-file-view]');
    const body = file.locator('[data-markdown]').first();
    await expectRendered(body, rich);
    await expectVisible(body.getByText(rich.html, { exact: true }), 'the line of raw HTML, shown as the text it is');
    await expectCount(body.locator('b, img, script'), 0, 'and no element made of it');
    await expectVisible(body.getByText(rich.unsafe, { exact: true }), 'a javascript: link, shown as its words');
    await expectCount(page.locator('a[href^="javascript:" i]'), 0, 'and no link on the page runs script');
    const link = body.getByRole('link', { name: rich.link.text });
    await expectVisible(link, `a link, as a link (${rich.link.text})`);
    const [href, target, rel] = await Promise.all([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]);
    if (href !== rich.link.href || target !== '_blank' || !rel?.split(' ').includes('noreferrer')) {
      throw new Refused(
        `a link opens in a new tab and gives the page it opens nothing of this one — href ${href}, target ${target}, rel ${rel}`,
      );
    }

    await expectFileKeys(file, { workflow: rich.workflow, model: rich.model }, CARD_KEY_MEANINGS);
    await scrollFrame(page, 'end');
    await expectUncovered(
      file.locator('section[aria-label="Keys"] [data-key]').last(),
      'the last key row is in the window with nothing over it once the page is scrolled to its end',
    );
    await scrollFrame(page, 0);
    await expectSource(file, body, `nemia get card ${rich.name}`, before ?? '');
    await page.getByRole('tab', { name: /^Files/ }).click();
    await expectVisible(page.locator('[data-file-row]').first(), "the Files tab holds the card's files as a tree");
    if (!new URL(page.url()).searchParams.has('tab', 'files'))
      throw new Refused(`the Files tab is kept in the address — it is ${page.url()}`);
    await page.goBack();
    if (new URL(page.url()).searchParams.has('tab')) throw new Refused(`Back leaves the Files tab — the address is ${page.url()}`);
    await expectVisible(file, "and About shows the card's file again");
    await page.setViewportSize({ width: 360, height: 800 });
    await idle(page);
    const past = await widthPast(page);
    if (past > 0) throw new Refused(`at 360 pixels nothing scrolls sideways — the page is ${past} pixels wider`);
    if (storedCard(rich.name) !== before)
      throw new Refused(`a card's page writes nothing — the card ${rich.name} changed while it was open`);
  },
} satisfies PageSpec;
