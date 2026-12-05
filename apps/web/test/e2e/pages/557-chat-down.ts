import path from 'node:path';
import { chatFieldOf, chatPanelOf, expectCues, herChat, herFaceOf, openChat, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The composer's words while she is down. */
const WAITING = 'Write now; she reads it when she is up';

/** The composer's words while she rests. */
const WAKES = 'Write to her; your message wakes her';

/** Her session cannot start: the band says why in the keeper's words, and what the person writes waits for her in the outbox. */
async function expectDown(page: Parameters<PageSpec['expect']>[0], words: string) {
  const panel = await openChat(page);
  const band = panel.locator('[data-band="cannot-start"]');
  await expectVisible(band, 'the panel says she cannot start');
  if ((await band.getAttribute('role')) !== 'alert') throw new Refused('and says it as an alarm: the keeper failed');
  const said = (await band.textContent()) ?? '';
  if (!said.includes('Your factories still tick; gates still come to you. What you write waits for her.'))
    throw new Refused(`it says what still runs without her — it says ${JSON.stringify(said)}`);
  if (!said.includes(words)) throw new Refused(`and why she cannot start (${words}) — it says ${JSON.stringify(said)}`);
  const placeholder = await chatFieldOf(page).getAttribute('placeholder');
  if (placeholder !== WAITING) throw new Refused(`the composer takes words for her all the same — it says ${placeholder}`);
}

export default {
  /**
   * Nemia resting, then down. Her task filed with no session of hers on the daemon: she rests, a Resting cue beside her face, no band
   * in her panel, and what the person writes is taken by the api, waits in her outbox and wakes her. At Manual with her session still
   * up she reads up: her face reads her session alone. Her folder untrusted, a message wakes her no more: a Down cue, her panel says
   * where she is, as the api's state says it (filed, her task being open), and where it
   * is started. Her level and her task are the page's, taken back after.
   */
  name: 'chat-down',
  route: '/',
  expect: async (page) => {
    const back = herChat({ session: 'none' });
    try {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectCues(
        page,
        (words) => words.includes('Resting') && !words.includes('Down'),
        'a Resting cue is said at her face, not Down',
      );
      const panel = await openChat(page);
      await expectCount(panel.locator('[data-band="cannot-start"]'), 0, 'no band says she cannot start: she is there to talk to');
      const placeholder = await chatFieldOf(page).getAttribute('placeholder');
      if (placeholder !== WAKES) throw new Refused(`the composer says a message wakes her — it says ${placeholder}`);
      await settled(page);
      await photograph(page, path.join(OUT, `chat-down-resting-${await themeOf(page)}.png`), { fullPage: true });

      const field = chatFieldOf(page);
      await field.fill('Start the kit cards when you are back.');
      const [sent] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/nemia/chat/send', {
          timeout: WAIT_MS,
        }),
        field.press('Enter'),
      ]);
      if (sent.status() !== 201)
        throw new Refused(`the api takes what was written while she rests — it answered ${sent.status()}: ${await sent.text()}`);
      await expectVisible(
        chatPanelOf(page).locator('[data-chat-bubble="person"]', { hasText: 'Start the kit cards when you are back.' }),
        'and it waits in her outbox, drawn as the person’s own words',
      );
      await expectCount(chatPanelOf(page).locator('[data-chat-kept]'), 0, 'nothing is kept in the browser: the api has it');
      await settled(page);
      await photograph(page, path.join(OUT, `chat-down-waiting-${await themeOf(page)}.png`), { fullPage: true });
      back();

      const stopping = herChat({ level: 'manual', session: 'up' });
      try {
        await page.reload({ waitUntil: 'load' });
        await idle(page);
        await expectVisible(
          herFaceOf(page).locator('[data-nemia-face]:not([data-nemia-face="sleepy"])'),
          'at Manual with her session still up, before the keeper ends it, her face is not asleep',
        );
        await expectCues(page, (words) => !words.includes('Down'), 'and no Down cue is said: her face reads her session, never the level');
      } finally {
        stopping();
      }

      const down = herChat({ session: 'none', untrusted: 'Claude Code did not take the trust of her folder: mend its file.' });
      try {
        await page.reload({ waitUntil: 'load' });
        await idle(page);
        await expectCues(page, (words) => words.includes('Down'), 'her folder untrusted, a Down cue is said at her face');
        await expectDown(page, 'Claude Code did not take the trust of her folder: mend its file.');
        await settled(page);
        await photograph(page, path.join(OUT, `chat-down-untrusted-${await themeOf(page)}.png`), { fullPage: true });
      } finally {
        down();
      }

      const unkept = herChat({
        session: 'none',
        unkept: { message: 'The runtime refused her task: mend its file.', since: '2026-10-15T12:05:00.000Z' },
      });
      try {
        await page.reload({ waitUntil: 'load' });
        await idle(page);
        await expectDown(page, 'The runtime refused her task: mend its file.');
        await settled(page);
        await photograph(page, path.join(OUT, `chat-down-unkept-${await themeOf(page)}.png`), { fullPage: true });
      } finally {
        unkept();
      }
    } finally {
      back();
    }
  },
} satisfies PageSpec;
