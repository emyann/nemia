import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Locator, Page, Request } from 'playwright';
import { herChat, openChat, photograph, sidebarPlaceLitOf, sidebarPlaceOf, themeOf, trailLevel } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { WAITING_SELECTOR } from '../../../src/lib/api/proposals.ts';
import { AGENTS, WORKFLOWS, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, dropStoredProposals, numberedDefinitions, store, storeFactory } from '../world.ts';

/** The factory the page writes, on the checkout, offering WORKFLOWS' workflow of yours. */
const FACTORY = 'proposing-e2e';

/** The title the proposal is made with, which its row's link says. */
const PROPOSAL_TITLE = 'the plan needs its notes written';

/** The hire the proposal changes: the seeded agent hired into `plan` of the workflow of yours. */
const HIRE = `${WORKFLOWS.yours.name}.plan`;

/** Her message, linking the proposal by its board page, as `nemia.md` teaches her. */
const said = (name: string) =>
  `I proposed [${name}](/factories/${FACTORY}/proposals/${name}): it hires ${AGENTS.seeded.name} into plan, and it widens access.`;

const goto = async (page: Page, to: string) => {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
};

/** How long after the page answers a read still counts as its mount's: the pane's inbox read (`factoryInboxQuery`) is not polled. */
const QUEUE_POLL_MS = 5_000;

/** Each request the page makes while `work` runs. */
async function heardDuring(page: Page, work: () => Promise<void>) {
  const heard: Request[] = [];
  const hear = (request: Request) => heard.push(request);
  page.on('request', hear);
  try {
    await work();
  } finally {
    page.off('request', hear);
  }
  return heard;
}

/** The path of a request's address. */
const pathOf = (request: Request) => new URL(request.url()).pathname;

/**
 * The reads of `asked` the page made as it mounted, by the browser's own clock: each sent before `QUEUE_POLL_MS` had passed since the
 * first was answered. The pane mounts after the route's loader has its answer, so its first poll is sent no sooner than that: a
 * poll is never counted, however long the page took to load and settle, and a second read as it mounts always is.
 * @param asked The requests of one read, as the page sent them.
 */
function mountReads(asked: readonly Request[]) {
  const timed = asked.filter((r) => r.timing().startTime > 0).sort((a, b) => a.timing().startTime - b.timing().startTime);
  const first = timed[0];
  if (first === undefined) return [] satisfies Request[];
  const answered = first.timing().startTime + first.timing().responseEnd;
  return timed.filter((r) => r.timing().startTime < answered + QUEUE_POLL_MS) satisfies Request[];
}

/** A proposal as the keyspace holds it: its JSON, read loosely, as the page changes a field or two of it. */
type Held = { metadata: { name: string }; status: Record<string, unknown> & { changes: { access: string }[] } };

/**
 * The row `name` of FACTORY in the store's keyspace (`<store>/db/state.db`, its `proposals` table), written as `next` makes it from
 * the proposal `from` holds: one transaction that reads the row of each and writes the row of `name` at the store's next revision with a
 * row of the change log, as the store writes one, naming the same Files; `next` answering undefined deletes it. What the page sets that no
 * caller of the api can (who proposed it, that it widens), and a proposal planted beside another and taken back.
 * @param from The proposal read.
 * @param name The proposal written.
 * @param next The proposal to write, from the one read; undefined deletes it.
 */
function keyspaceWritten(from: string, name: string, next: (read: Held) => Held | undefined) {
  const db = new DatabaseSync(path.join(store!, 'db', 'state.db'), { timeout: 30_000 });
  type Row = { created_revision: number; objects_file: string; result_file: string | null; doc: string };
  try {
    db.exec('BEGIN IMMEDIATE');
    const latest = (n: string) =>
      db
        .prepare('SELECT created_revision, objects_file, result_file, doc FROM proposals WHERE namespace = ? AND name = ?')
        .get(FACTORY, n) as Row | undefined;
    const read = latest(from);
    if (read === undefined) throw new Refused(`the keyspace holds no proposal ${from} to write ${name} from`);
    const was = latest(name);
    const written = next(JSON.parse(read.doc) as Held);
    const kids = db
      .prepare('SELECT side, ord, kind, name, verb, doc, added, removed FROM proposal_objects WHERE namespace = ? AND proposal = ?')
      .all(FACTORY, from) as {
      side: string;
      ord: number;
      kind: string;
      name: string;
      verb: string | null;
      doc: string;
      added: number | null;
      removed: number | null;
    }[];
    const head = (db.prepare('SELECT head FROM store_revision').get() as { head: number }).head + 1;
    const created = was?.created_revision ?? head;
    if (written === undefined) {
      db.prepare('DELETE FROM proposals WHERE namespace = ? AND name = ?').run(FACTORY, name);
      for (const file of [read.objects_file, read.result_file]) {
        if (file === null) continue;
        const kept = db
          .prepare('SELECT 1 AS held FROM proposals WHERE namespace = ? AND (objects_file = ? OR result_file = ?)')
          .get(FACTORY, file, file);
        if (kept !== undefined) continue;
        db.prepare('DELETE FROM files WHERE namespace = ? AND name = ?').run(FACTORY, file);
        fs.rmSync(path.join(store!, 'files', FACTORY, file), { force: true });
      }
    } else {
      const status = written.status as { phase?: string; proposedBy?: { agent?: string; user?: string } };
      db.prepare('DELETE FROM proposals WHERE namespace = ? AND name = ?').run(FACTORY, name);
      db.prepare(
        'INSERT INTO proposals (namespace, name, revision, created_revision, phase, title, proposed_by, created_at, objects_file, result_file, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        FACTORY,
        name,
        head,
        created,
        status.phase ?? 'waiting',
        '',
        status.proposedBy?.agent ?? status.proposedBy?.user ?? '',
        '',
        read.objects_file,
        read.result_file,
        JSON.stringify(written),
      );
      for (const kid of kids)
        db.prepare(
          'INSERT INTO proposal_objects (namespace, proposal, side, ord, kind, name, verb, doc, added, removed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(FACTORY, name, kid.side, kid.ord, kid.kind, kid.name, kid.verb, kid.doc, kid.added, kid.removed);
    }
    db.prepare("INSERT INTO changes (revision, kind, namespace, name, created_revision, deleted) VALUES (?, 'proposals', ?, ?, ?, ?)").run(
      head,
      FACTORY,
      name,
      created,
      written === undefined ? 1 : 0,
    );
    db.prepare('UPDATE store_revision SET head = ?').run(head);
    db.exec('COMMIT');
  } catch (err) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw err;
  } finally {
    db.close();
  }
}

/** The proposal `name` of FACTORY written again as one already applied, under `applied`: a proposal that waits no more beside it. */
function appliedBeside(name: string, applied: string) {
  keyspaceWritten(name, applied, (proposal) => ({
    ...proposal,
    metadata: { ...proposal.metadata, name: applied },
    status: { ...proposal.status, phase: 'applied', approvedBy: { by: 'person', at: '2026-11-15T10:00:00.000Z' } },
  }));
}

/**
 * The Runs of FACTORY, loaded whole beside an applied proposal written next to the one that waits (`appliedBeside`), asks its factory's
 * cards in play once as it mounts (`mountReads`), never every card of every factory, and the pane's Proposals line asks the
 * proposals that
 * wait (`WAITING_SELECTOR`), never the whole list, and counts the one: the pane's readers of the cards share one read, and only the
 * proposals page reads every proposal whole. The applied proposal is taken back.
 * @param page The page.
 * @param name The proposal that waits.
 */
async function runsReads(page: Page, name: string) {
  const proposals = `/api/namespaces/${FACTORY}/proposals`;
  const applied = `${name}-applied`;
  appliedBeside(name, applied);
  try {
    const heard = await heardDuring(page, async () => {
      await goto(page, `/factories/${FACTORY}/runs`);
      await expectVisible(
        sidebarPlaceOf(page, 'Proposals').locator('[data-slot="badge"]', { hasText: /^1$/ }),
        'the sidebar counts the proposal that waits, and not the one applied beside it',
      );
    });
    const every = heard.filter((r) => pathOf(r) === '/api/cards');
    if (every.length > 0)
      throw new Refused(`the Runs never ask every card of every factory — it asked ${every.map((r) => r.url()).join(', ')}`);
    const cards = mountReads(heard.filter((r) => pathOf(r) === `/api/namespaces/${FACTORY}/cards`));
    if (cards.length !== 1)
      throw new Refused(
        `the Runs ask the factory's cards once as they mount — it asked ${cards.length} times: ${cards.map((r) => r.url()).join(', ')}`,
      );
    const selector = new URL(cards[0]?.url() ?? '').searchParams.get('fieldSelector');
    if (selector !== 'status.inPlay=true')
      throw new Refused(`the Runs ask the api for the cards in play (status.inPlay=true) — it asked with ${selector}`);
    const asked = heard.filter((r) => pathOf(r) === proposals).map((r) => new URL(r.url()));
    if (!asked.some((url) => url.searchParams.get('fieldSelector') === WAITING_SELECTOR))
      throw new Refused(`the pane asks ${proposals} for the proposals that wait (${WAITING_SELECTOR}) — it asked none`);
    const whole = asked.filter((url) => url.searchParams.get('fieldSelector') !== WAITING_SELECTOR);
    if (whole.length > 0)
      throw new Refused(
        `the Runs never ask the whole list of proposals — it asked ${whole.map((u) => `${u.pathname}${u.search}`).join(', ')}`,
      );
  } finally {
    keyspaceWritten(applied, applied, () => undefined);
  }
}

/** A POST to the api from the page, as the board makes one: no session token, so the person's. Its status and answer. */
const post = (page: Page, at: string, body: unknown) =>
  page.evaluate(
    async ([to, sent]) => {
      const res = await fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sent) });
      return { status: res.status, answer: (await res.json()) as unknown };
    },
    [at, body] as const,
  ) satisfies Promise<{ status: number; answer: unknown }>;

/** A write to the api from the page, as the board makes one: its status. */
const send = (page: Page, method: 'PUT' | 'DELETE', at: string, body: unknown) =>
  page.evaluate(
    async ([how, to, sent]) =>
      (
        await fetch(to, {
          method: how,
          headers: { 'content-type': 'application/json' },
          ...(sent === undefined ? {} : { body: JSON.stringify(sent) }),
        })
      ).status,
    [method, at, body] as const,
  ) satisfies Promise<number>;

/**
 * The proposal made through the api's door, an update of the hire at the version it reads, then its record made Nemia's and widening, as
 * her session would have made it: the door's own decode reads it back. Its name.
 */
async function proposed(page: Page) {
  numberedDefinitions();
  const hire = await page.evaluate(
    async (to) => (await (await fetch(to)).json()) as { metadata: { resourceVersion: string } },
    `/api/namespaces/${FACTORY}/hires/${HIRE}`,
  );
  const made = await post(page, `/api/namespaces/${FACTORY}/proposals`, {
    objects: [
      {
        kind: 'Hire',
        verb: 'update',
        metadata: { name: HIRE, namespace: FACTORY, resourceVersion: hire.metadata.resourceVersion },
        spec: { workflow: WORKFLOWS.yours.name, step: 'plan', agent: AGENTS.seeded.name },
      },
    ],
    title: PROPOSAL_TITLE,
  });
  if (made.status !== 201) throw new Refused(`the api makes the proposal — it answered ${made.status}: ${JSON.stringify(made.answer)}`);
  const name = (made.answer as { metadata: { name: string } }).metadata.name;
  keyspaceWritten(name, name, (proposal) => ({
    ...proposal,
    status: {
      ...proposal.status,
      proposedBy: { agent: 'nemia' },
      widens: true,
      changes: proposal.status.changes.map((c) => ({ ...c, access: 'widens' })),
    },
  }));
  return name;
}

/** Her message draws the proposal under her words, widening; a click on Approve applies it, and no button remains. */
async function approvedInChat(page: Page, name: string) {
  const panel = await openChat(page);
  const part = panel.locator(`[data-chat-proposal="${name}"]`);
  await expectVisible(part.locator(`[data-proposal="${name}"][data-proposal-phase="waiting"]`), 'her message draws the proposal, waiting');
  await expectVisible(part.locator('[data-proposal-widens]'), 'with its Widens access mark');
  await part.scrollIntoViewIfNeeded();
  await settled(page);
  await photograph(panel, path.join(OUT, `proposal-chat-waiting-${await themeOf(page)}.png`));
  await part.locator('[data-proposal-approve]').click();
  await expectVisible(part.locator(`[data-proposal-phase="applied"]`).filter({ hasText: 'applied' }), 'approved, it reads applied');
  await expectCount(part.locator('[data-proposal-approve], [data-proposal-decline]'), 0, 'and offers no judgement the api would refuse');
  await settled(page);
  await photograph(panel, path.join(OUT, `proposal-chat-applied-${await themeOf(page)}.png`));
}

/**
 * The proposal's part, in `phase`, draws the diff of its one change: the hire's agent added under its path, and no other field, edged as
 * it widens access.
 */
async function diffShown(page: Page, name: string, phase: 'waiting' | 'applied') {
  const diff = page.locator(`[data-proposal="${name}"][data-proposal-phase="${phase}"] [data-proposal-diff="hires/${HIRE}"]`);
  const field = diff.locator(`[data-diff-field="hire ${HIRE} · agent"]`);
  await expectVisible(field, `${phase}, its diff shows the hire's agent under "hire ${HIRE} · agent"`);
  await expectVisible(field.locator('[data-line="added"]', { hasText: AGENTS.seeded.name }), `${phase}, the agent it hires is added`);
  await expectCount(diff.locator('[data-diff-field]'), 1, `${phase}, and no other field of the hire`);
  await expectCount(page.locator('[data-proposal-diff][data-diff-widens]'), 1, `${phase}, the change that widens access is edged`);
}

/** The sidebar's Proposals, lit on the page at hand, and alone lit. */
async function proposalsLit(page: Page, where: string) {
  await expectVisible(sidebarPlaceOf(page, 'Proposals').and(sidebarPlaceLitOf(page)), `${where}: the sidebar's Proposals is lit`);
  await expectCount(sidebarPlaceLitOf(page), 1, `${where}: and it alone`);
}

/**
 * The waiting proposal sits in the plate of what waits on you, its Review a link to its page; choosing its status in the rail writes
 * `status=waiting` to the address and says what is shown, which survives a reload; Show all clears the address; an address that holds a
 * choice no proposal holds shows the whole list with no bar.
 */
async function filterRoundTrip(page: Page, name: string) {
  const row = page.locator(`[data-proposals-waiting] [data-factory-proposal="${name}"]`);
  await expectVisible(row, 'the waiting proposal sits in the plate of what waits on you');
  const review = row.getByRole('link', { name: 'Review' });
  await expectVisible(review, 'with its Review');
  if (!(await review.getAttribute('href'))?.endsWith(`/proposals/${name}`)) throw new Refused("its Review opens the proposal's page");
  const choice = page.locator('[data-proposal-filters] [data-filter-choice="waiting"]');
  await expectVisible(choice, 'the rail offers the status it holds');
  await choice.click();
  await page.waitForURL((url) => url.searchParams.get('status') === 'waiting', { timeout: WAIT_MS });
  await expectVisible(page.locator('[data-proposals-filtered]'), 'a choice on, the bar says what is shown');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  await expectVisible(
    page.locator('[data-filter-choice="waiting"][data-filter-current]'),
    'after a reload the choice is still the current one',
  );
  await page.locator('[data-proposals-filtered]').getByRole('button', { name: 'Show all' }).click();
  await page.waitForURL((url) => !url.searchParams.has('status'), { timeout: WAIT_MS });
  await expectCount(page.locator('[data-proposals-filtered]'), 0, 'Show all clears the choice and the bar');
  await goto(page, `/factories/${FACTORY}/proposals?workflow=nowhere&status=mistyped`);
  await expectVisible(row, 'a choice no proposal holds shows the whole list');
  await expectCount(page.locator('[data-proposals-filtered]'), 0, 'with no bar');
  await goto(page, `/factories/${FACTORY}/proposals`);
}

/**
 * Waiting, the proposal is listed on the factory's proposals page, and the sidebar's Proposals counts it as one that waits on you;
 * its own page shows the diff of what it changes (`diffShown`); the factory's Runs
 * draw no proposal and no template, and ask its cards once and no whole list of proposals (`runsReads`).
 */
async function listedWaiting(page: Page, name: string) {
  await runsReads(page, name);
  await expectCount(page.locator('[data-factory-proposals], [data-factory-proposal]'), 0, "the factory's Runs list no proposal");
  await expectCount(page.locator('[data-template]'), 0, 'nor any template');
  await goto(page, `/factories/${FACTORY}/proposals`);
  await expectVisible(
    page.locator(`[data-factory-proposal="${name}"][data-proposal-phase="waiting"]`),
    'the proposals page lists it, waiting',
  );
  await expectVisible(
    sidebarPlaceOf(page, 'Proposals').locator('[data-slot="badge"]', { hasText: /^1$/ }),
    "the sidebar's Proposals counts it as waiting on you",
  );
  await proposalsLit(page, 'on the proposals page');
  await filterRoundTrip(page, name);
  await settled(page);
  await photograph(page, path.join(OUT, `proposal-list-${await themeOf(page)}.png`));
  await goto(page, `/factories/${FACTORY}/proposals/${name}`);
  await diffShown(page, name, 'waiting');
  await settled(page);
  await photograph(page, path.join(OUT, `proposal-page-waiting-${await themeOf(page)}.png`));
  await goto(page, '/runs');
}

/**
 * The proposals page draws an applied proposal's message nowhere, its tag saying it, and a failed one's in the error colour: a proposal
 * `name` written again as one that failed beside it, under `failed`, with the machinery's message, then taken back.
 * @param page The page.
 * @param name The applied proposal.
 */
async function messagesToned(page: Page, name: string) {
  const failed = `${name}-failed`;
  keyspaceWritten(name, failed, (proposal) => ({
    ...proposal,
    metadata: { ...proposal.metadata, name: failed },
    status: { ...proposal.status, phase: 'failed', message: 'the hire moved while this applied: nothing was written.' },
  }));
  try {
    await goto(page, `/factories/${FACTORY}/proposals`);
    const message = page.locator(`[data-factory-proposal="${failed}"][data-proposal-phase="failed"] [data-proposal-message]`);
    await expectVisible(message, "the failed proposal's row says its message");
    await expectCount(
      page.locator(`[data-factory-proposal="${name}"][data-proposal-phase="applied"] [data-proposal-message]`),
      0,
      "the applied proposal's row draws no message: its tag says it",
    );
    const [drawn, error] = await message.evaluate((element) => {
      const probe = document.createElement('span');
      probe.className = 'text-error';
      element.append(probe);
      const colours = [getComputedStyle(element).color, getComputedStyle(probe).color];
      probe.remove();
      return colours;
    });
    if (drawn !== error) throw new Refused(`the failed proposal's message is in the error colour ${error} — it is in ${drawn}`);
  } finally {
    keyspaceWritten(failed, failed, () => undefined);
  }
}

/**
 * Applied, the proposals page lists it so, with no message line (`messagesToned`), and the sidebar's Proposals shows no count; its link
 * opens the proposal page with the same part, Proposals still lit, which draws no message either, whose way back leads to the proposals
 * page.
 */
async function listedOnPage(page: Page, name: string) {
  await messagesToned(page, name);
  await goto(page, `/factories/${FACTORY}/proposals`);
  const row = page.locator(`[data-factory-proposal="${name}"][data-proposal-phase="applied"]`);
  await expectVisible(row, 'the proposals page lists the proposal, applied');
  await expectVisible(page.locator('[data-proposals-day]').filter({ has: row }), 'in the section of the day it was made');
  const rail = await page.locator('[data-proposal-filters]').boundingBox();
  const list = await row.boundingBox();
  if (!rail || !list || rail.x + rail.width > list.x) throw new Refused('the filter rail sits left of the list in the wide frame');
  await expectCount(
    sidebarPlaceOf(page, 'Proposals').locator('[data-slot="badge"]'),
    0,
    "the sidebar's Proposals shows no count: none waits on you now",
  );
  await row.getByRole('link', { name: PROPOSAL_TITLE }).click();
  await page.waitForURL((url) => url.pathname === `/factories/${FACTORY}/proposals/${name}`, { timeout: WAIT_MS });
  await expectVisible(page.locator(`[data-proposal-page] [data-proposal="${name}"][data-proposal-phase="applied"]`), 'its page draws it');
  await diffShown(page, name, 'applied');
  await expectCount(page.locator('[data-proposal-page] [data-proposal-message]'), 0, "the applied proposal's page draws no message");
  await proposalsLit(page, "on a proposal's page");
  await settled(page);
  await photograph(page, path.join(OUT, `proposal-page-${await themeOf(page)}.png`));
  await trailLevel(page, 'Proposals').click();
  await page.waitForURL((url) => url.pathname === `/factories/${FACTORY}/proposals`, { timeout: WAIT_MS });
  await expectVisible(row, "its trail's Proposals leads to the proposals page");
}

/** The sections of a proposal's page, by their names, from the top of the page down. */
const SECTIONS = ['head', 'text', 'changes', 'decision', 'diffs', 'facts'];

/**
 * The applied proposal's page at 1000 px stacks its sections head, text, changes, decision, diffs and facts from the top down; at 1600
 * px the decision stands right of the diffs, and its aside is sticky.
 * @param page The page.
 * @param name The proposal.
 */
async function stackedInOrder(page: Page, name: string) {
  const was = page.viewportSize() ?? { width: 1280, height: 720 };
  try {
    await page.setViewportSize({ width: 1000, height: 700 });
    await goto(page, `/factories/${FACTORY}/proposals/${name}`);
    const part = page.locator(`[data-proposal-page] [data-proposal="${name}"]`);
    const sections = part.locator('[data-proposal-section]');
    await expectCount(sections, SECTIONS.length, 'the page draws its six sections');
    const down = async () =>
      (
        await sections.evaluateAll((els) =>
          els.map((el) => ({ name: el.getAttribute('data-proposal-section'), top: el.getBoundingClientRect().top })),
        )
      )
        .sort((a, b) => a.top - b.top)
        .map((section) => section.name);
    const order = await down();
    if (order.join() !== SECTIONS.join())
      throw new Refused(`at 1000 px the page stacks ${SECTIONS.join(', ')} from the top — it stacks ${order.join(', ')}`);
    await page.setViewportSize({ width: 1600, height: 400 });
    await settled(page);
    const decision = await part.locator('[data-proposal-section="decision"]').boundingBox();
    const diffs = await part.locator('[data-proposal-section="diffs"]').boundingBox();
    if (decision === null || diffs === null || decision.x < diffs.x + diffs.width)
      throw new Refused('at 1600 px the decision stands right of the diffs');
    const position = await part.locator('aside').evaluate((el) => getComputedStyle(el).position);
    if (position !== 'sticky')
      throw new Refused(
        `at 1600 px the aside is sticky, so the decision stays in view where the diffs are taller than it — it is ${position}`,
      );
  } finally {
    await page.setViewportSize(was);
  }
}

/**
 * Propose undo, pressed on the applied proposal's page, opens the proposal it made: its page, waiting, titled Undo and the name. The
 * proposal it made is taken back.
 * @param page The page.
 * @param name The applied proposal.
 */
async function undoneFromPage(page: Page, name: string) {
  const own = `/factories/${FACTORY}/proposals/${name}`;
  await goto(page, own);
  await page.locator(`[data-proposal-page] [data-proposal="${name}"] [data-proposal-undo]`).click();
  await page.waitForURL((url) => url.pathname.startsWith(`/factories/${FACTORY}/proposals/`) && url.pathname !== own, { timeout: WAIT_MS });
  const made = new URL(page.url()).pathname.split('/').at(-1) ?? '';
  try {
    const part = page.locator(`[data-proposal-page] [data-proposal="${made}"][data-proposal-phase="waiting"]`);
    await expectVisible(part, 'the undo is a new proposal, waiting on its own page');
    await expectVisible(part.locator('[data-proposal-title]', { hasText: `Undo ${name}` }), 'titled Undo and the name of the proposal');
  } finally {
    await goto(page, `/factories/${FACTORY}/proposals`);
    keyspaceWritten(made, made, () => undefined);
  }
}

/** The factory, made from a template, whose own tree holds the agent `VIEWED`'s step names: a proposal writes a workflow into it. */
const TREED = { name: 'viewing-e2e', template: { source: '/drafts/team', version: '0.1.0', params: {} } };

/** A workflow proposed: its one step, which an agent the factory holds fills, adds a field to its output and has a gate view of both. */
const VIEWED = {
  name: 'viewed-e2e',
  spec: {
    description: 'Writes the notes of a change, and asks.',
    nodes: [
      {
        name: 'note',
        keys: { kind: 'step', place: 'git', agent: AGENTS.seeded.name, output: 'note.schema.json', gateView: 'note.gate-view.json' },
        body: 'Write the notes.',
      },
    ],
    files: [
      {
        path: 'note.schema.json',
        text: JSON.stringify({
          type: 'object',
          properties: { risks: { type: 'string' } },
          required: ['risks'],
          additionalProperties: false,
        }),
      },
      {
        path: 'note.gate-view.json',
        text: JSON.stringify({
          root: 'root',
          elements: { root: { type: 'Stack', props: {}, children: ['field:notes', 'field:risks'] } },
        }),
      },
    ],
  },
};

/**
 * A proposal of a workflow whose step has a gate view draws that view on its page before it applies, filled by the real api: a field of
 * the agent that fills the step, as the factory holds it, and the step's own. The factory and the proposal are taken back.
 * @param page The page.
 */
async function viewDrawn(page: Page) {
  const folder = path.join(store!, 'factories', TREED.name);
  const agents = path.join(folder, 'tree', 'workflows', 'agents');
  const { name: agent, description, keys, body, schema } = AGENTS.seeded;
  fs.mkdirSync(agents, { recursive: true });
  fs.writeFileSync(path.join(folder, 'tree', 'factory.json'), `${JSON.stringify({ workflows: [], hires: {} }, null, 2)}\n`);
  fs.writeFileSync(path.join(agents, `${agent}.md`), `---\ndescription: ${description}\noutput: ${keys.output}\n---\n${body}\n`);
  fs.writeFileSync(path.join(agents, keys.output), `${schema}\n`);
  storeFactory(TREED.name, JSON.stringify({ volumes: worked([path.join(store!, 'elsewhere')]), template: TREED.template }, null, 2));
  numberedDefinitions();
  try {
    await viewProposed(page);
    await goto(page, '/runs');
  } finally {
    dropStoredProposals(TREED.name);
    dropStoredFactory(TREED.name);
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** The proposal of `VIEWED` into `TREED`, and its page. */
async function viewProposed(page: Page) {
  const made = await post(page, `/api/namespaces/${TREED.name}/proposals`, {
    objects: [{ kind: 'Workflow', verb: 'create', metadata: { name: VIEWED.name, namespace: TREED.name }, spec: VIEWED.spec }],
    title: 'the notes get a gate',
  });
  if (made.status !== 201) throw new Refused(`the api makes the proposal — it answered ${made.status}: ${JSON.stringify(made.answer)}`);
  const { name } = (made.answer as { metadata: { name: string } }).metadata;
  await goto(page, `/factories/${TREED.name}/proposals/${name}`);
  const views = page.locator('[data-proposal-page] [data-proposal-views]');
  const drawing = views.locator('[data-view-preview="gate"][data-stand="now"]');
  await expectVisible(drawing.getByText('Notes', { exact: true }), "the gate view proposed is drawn with its agent's field");
  await expectVisible(drawing.getByText('Risks', { exact: true }), "and with the step's own");
  await views.scrollIntoViewIfNeeded();
  await settled(page);
  await photograph(page, path.join(OUT, `proposal-view-${await themeOf(page)}.png`));
}

/**
 * Her roles, written over the api as the person writes them: a Role of FACTORY that grants the approval of proposals and the updates of
 * hires, and a RoleBinding of it to her, so that the rule she proposed reaches nothing her roles do not grant.
 */
async function herRoleBound(page: Page) {
  const role = await send(page, 'PUT', `/api/namespaces/${FACTORY}/roles/nemia-approves`, {
    rules: [
      { resources: ['proposals/approve'], resourceNames: [], verbs: ['create'] },
      { resources: ['hires'], resourceNames: [], verbs: ['update'] },
    ],
  });
  const binding = await send(page, 'PUT', `/api/namespaces/${FACTORY}/rolebindings/nemia-approves`, {
    roleRef: { kind: 'Role', name: 'nemia-approves' },
    subjects: [{ kind: 'Agent', name: 'nemia' }],
  });
  if (role !== 200 || binding !== 200) throw new Refused(`her role and its binding are written: the api answered ${role} and ${binding}`);
}

/** Her rule over FACTORY's proposals, as she proposes it: approve the updates of hires she makes, never where they widen access. */
const PROPOSAL_RULE = {
  id: 'hires-e2e',
  answer: 'approve-proposal',
  factory: FACTORY,
  resources: ['hires'],
  resourceNames: [],
  verbs: ['update'],
  widens: false,
  proposedBy: ['nemia'],
};

/** Press `control` and refuse any answer but a 200 to the write of her rule by `method`. */
async function ruleWritten(page: Page, control: Locator, method: 'PUT' | 'DELETE', what: string) {
  const [answer] = await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() === method && new URL(r.url()).pathname === `/api/policy/nemia/rules/${PROPOSAL_RULE.id}`,
      {
        timeout: WAIT_MS,
      },
    ),
    control.click(),
  ]);
  if (answer.status() !== 200) throw new Refused(`${what} — the api answered ${answer.status()}: ${await answer.text()}`);
  await idle(page);
}

/**
 * Her policy on Nemia's page: her proposed rule over FACTORY's proposals waits on a Confirm; confirmed, it is in force over proposals
 * with a Drop, and reads in force among what she proposed, once her roles, written over the api, grant what it reaches; dropped, it is
 * out of force again. The folder of her rules is taken back.
 */
async function ruledOverProposals(page: Page) {
  const auto = path.join(store!, 'auto');
  fs.mkdirSync(auto, { recursive: true });
  fs.writeFileSync(
    path.join(auto, 'nemia.proposed.json'),
    JSON.stringify({ at: '2026-11-06T10:00:00.000Z', rules: [PROPOSAL_RULE], guidance: [], digest: 'none' }),
  );
  try {
    await herRoleBound(page);
    await goto(page, '/nemia');
    const part = page.locator('[data-nemia-page] [data-auto-rules]');
    const proposedRule = part.locator(`[data-auto-proposed="true"] [data-auto-proposal-rule="${PROPOSAL_RULE.id}"]`);
    await expectVisible(proposedRule.locator('[data-auto-confirm]'), 'her proposed rule over proposals waits on your Confirm');
    await proposedRule.scrollIntoViewIfNeeded();
    await settled(page);
    await photograph(part, path.join(OUT, `proposal-rules-proposed-${await themeOf(page)}.png`));
    await ruleWritten(page, proposedRule.locator('[data-auto-confirm]'), 'PUT', 'her rule over proposals is confirmed');
    const inForce = part.locator(`[data-auto-proposal-rules] [data-auto-proposal-rule="${PROPOSAL_RULE.id}"]`);
    await expectVisible(inForce.locator('[data-auto-drop]'), 'confirmed, it is in force over proposals, with a Drop');
    await expectVisible(proposedRule.locator('[data-auto-confirmed]'), 'and reads in force among what she proposed');
    await inForce.scrollIntoViewIfNeeded();
    await settled(page);
    await photograph(part, path.join(OUT, `proposal-rules-in-force-${await themeOf(page)}.png`));
    await ruleWritten(page, inForce.locator('[data-auto-drop]'), 'DELETE', 'her rule over proposals is dropped');
    await expectCount(part.locator('[data-auto-proposal-rules]'), 0, 'dropped, no rule over proposals is in force');
  } finally {
    await send(page, 'DELETE', `/api/namespaces/${FACTORY}/rolebindings/nemia-approves`, undefined);
    await send(page, 'DELETE', `/api/namespaces/${FACTORY}/roles/nemia-approves`, undefined);
    fs.rmSync(auto, { recursive: true, force: true });
  }
}

export default {
  /**
   * A factory's proposal on the board. In a factory the page writes, a proposal of Nemia's that widens access (its record changed in the
   * store's keyspace), which her message links: her chat draws it under her words with its mark, and Approve applies it there, after
   * which it offers nothing. The factory's proposals page lists it, waiting, then applied, the pane's Proposals lit and counting what
   * waits off the proposals that wait alone, and its Runs list none, asking the cards once; its link opens its page with the same part,
   * whose way back is the proposals page, each time with the diff of the hire it changes. Applied, its page stacks its sections in the
   * order the narrow form lists, stands the decision beside the diffs on a wide window, and Propose undo opens the proposal it made.
   * Another, of a workflow whose step has a gate view, draws that view before it applies.
   * On Nemia's settings, her proposed rule over the factory's proposals is confirmed, read in force, then dropped. The page takes back
   * the factory, its proposal, its folder and hires, and her chat, and her rules.
   */
  name: 'proposal',
  route: '/runs',
  expect: async (page) => {
    const factoryName = FACTORY;
    storeFactory(
      factoryName,
      JSON.stringify({ volumes: worked([path.join(store!, 'checkout')]), workflows: [WORKFLOWS.yours.name] }, null, 2),
    );
    let back: () => void = () => undefined;
    let made: string | undefined;
    try {
      const name = await proposed(page);
      made = name;
      back = herChat({ session: 'up', said: [{ text: said(name) }] });
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await listedWaiting(page, name);
      await approvedInChat(page, name);
      await listedOnPage(page, name);
      await stackedInOrder(page, name);
      await undoneFromPage(page, name);
      await viewDrawn(page);
      await ruledOverProposals(page);
    } finally {
      back();
      await goto(page, '/runs');
      if (made !== undefined) keyspaceWritten(made, made, () => undefined);
      fs.rmSync(path.join(store!, 'factories', FACTORY), { recursive: true, force: true });
      dropStoredFactory(factoryName);
    }
  },
} satisfies PageSpec;
