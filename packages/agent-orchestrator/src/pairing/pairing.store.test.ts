/**
 * The tickets on the store's disk: a pairing asked, approved by its code and claimed with its secret, and a first-visit link minted and
 * claimed, each answering a person's token once, minted at the claim and named after its client; and a file's upload link and
 * a factory's export link, whose claim answers who asked for it. No file holds a code, a secret or a token. The clock is seeded
 * (`nowMs`), never waited on. Refusals are asserted by their kind and exit code, never by their sentence.
 *
 * And the store against its machine (`ticket.ts`): each event brought to a ticket in each state leaves it in the state `ticketMove`
 * answers, or is refused as it refuses; and no file of `src` but the store names the folders of tickets.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { mintStandingToken, standingTokenOf, standingTokens, tokenDigest } from '../token/token.store.ts';
import {
  exportLinkClaimed,
  exportLinkMinted,
  exportLinksDir,
  linkMarked,
  linkMinted,
  linksDir,
  pairingApproved,
  pairingAsked,
  pairingMarked,
  pairingsDir,
  pairingsListed,
  uploadLinkClaimed,
  uploadLinkMinted,
  uploadLinksDir,
} from './pairing.store.ts';
import { linkClaimed, pairingClaimed } from './commands.verb.ts';
import { UPLOAD_LINK_TTL_MS } from './upload-link.ts';
import { LINK_TTL_MS, PAIRING_TTL_MS, TICKET_EVENTS, TICKET_STANDS, ticketMove, type TicketEvent } from './ticket.ts';
import type { StatusDetails, TicketState } from 'objects';
import { Effect, Layer } from 'effect';
import { TokenDoor, tokenDoorAt } from '../token/token.store.ts';

/** The pairing claimed at once, at the store `home` (`pairingClaimed`). */
const claimedNow = (home: string, id: string, secret: string, nowMs: number) =>
  Effect.runSync(Effect.provide(pairingClaimed(home, id, secret, nowMs), tokenDoorAt(home)));

/** The link claimed at once, at the store `home` (`linkClaimed`). */
const linkNow = (home: string, secret: string, nowMs: number) =>
  Effect.runSync(Effect.provide(linkClaimed(home, secret, nowMs), tokenDoorAt(home)));

const ROOT = scratch('wf-pairings-');

/** A store of its own under the scratch root, so each test reads only the tickets it made. */
const aStore = () => fs.mkdtempSync(path.join(ROOT, 'store-'));

/** A moment of the clock, a whole number of ms. */
const T0 = Date.parse('2026-11-12T09:00:00.000Z');

/** Whether `act` throws the refusal `kind`, exit 2. */
const refusedAs = (act: () => unknown, kind: typeof Conflict | typeof Forbidden | typeof NotFound | typeof Invalid) => {
  try {
    act();
  } catch (err) {
    assert.ok(err instanceof kind && err.exitCode === 2, String(err));
    return err.details;
  }
  return assert.fail('no refusal');
};

/** Every file's text under `dir`, hidden ones included. */
const textsUnder = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => fs.readFileSync(path.join(dir, name), 'utf8')) : [];

test('REFUSED: each entry point of a ticket names the field it was given: id, code, secret, client or base, and the user the ticket knows', () => {
  const home = aStore();
  const asked = pairingAsked(home, 'laptop', T0);
  const field = (details: StatusDetails | undefined) => details?.causes?.[0];
  assert.deepEqual(field(refusedAs(() => claimedNow(home, 'nosuch', asked.secret, T0), NotFound)), {
    reason: 'FieldValueNotFound',
    field: 'id',
  });
  assert.deepEqual(field(refusedAs(() => pairingApproved(home, 'AAAA-AAAA', 'owner', T0), NotFound)), {
    reason: 'FieldValueNotFound',
    field: 'code',
  });
  assert.deepEqual(field(refusedAs(() => linkNow(home, 'nosuch', T0), NotFound)), { reason: 'FieldValueNotFound', field: 'secret' });
  assert.deepEqual(field(refusedAs(() => pairingAsked(home, 'a b', T0), Invalid)), { reason: 'FieldValueInvalid', field: 'client' });
  assert.deepEqual(field(refusedAs(() => linkMinted(home, 'ftp://box', 'owner', T0), Invalid)), {
    reason: 'FieldValueInvalid',
    field: 'base',
  });
  pairingApproved(home, asked.code, 'ops', T0 + 1);
  claimedNow(home, asked.id, asked.secret, T0 + 2);
  assert.deepEqual(
    refusedAs(() => claimedNow(home, asked.id, asked.secret, T0 + 3), Conflict),
    {
      kind: 'User',
      name: 'ops',
      causes: [{ reason: 'FieldValueInvalid', field: 'id' }],
    },
  );
  const secret = secretOfLink(linkMinted(home, 'http://box:8787', 'owner', T0).url);
  linkNow(home, secret, T0 + 1);
  assert.deepEqual(
    refusedAs(() => linkNow(home, secret, T0 + 2), Conflict),
    {
      kind: 'User',
      name: 'owner',
      causes: [{ reason: 'FieldValueInvalid', field: 'secret' }],
    },
  );
});

test('a pairing asked, approved by its code and claimed answers a token of the person, named after its client, once', () => {
  const home = aStore();
  const asked = pairingAsked(home, 'laptop', T0);
  assert.match(asked.code, /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/, 'XXXX-XXXX, of an alphabet with no 0, O, 1, I or L');
  assert.equal(asked.expiresAt, new Date(T0 + PAIRING_TTL_MS).toISOString());
  const atRest = () => [...textsUnder(pairingsDir(home)), ...textsUnder(linksDir(home))];
  assert.ok(!atRest().some((t) => t.includes(asked.secret) || t.includes(asked.code.replace('-', ''))), 'no code nor secret at rest');
  assert.deepEqual(claimedNow(home, asked.id, asked.secret, T0 + 1), { phase: 'waiting' }, 'unapproved, it waits');
  assert.deepEqual(
    pairingsListed(home, T0 + 1).pairings.map((p) => [p.id, p.client, p.phase]),
    [[asked.id, 'laptop', 'waiting']],
  );
  const approved = pairingApproved(home, asked.code.toLowerCase().replace('-', ''), 'owner', T0 + 2);
  assert.equal(approved.phase, 'claimable', 'matched in lower case and with no dash');
  const claimed = claimedNow(home, asked.id, asked.secret, T0 + 3);
  assert.equal(claimed.phase, 'claimed');
  assert.equal(claimed.name, 'laptop');
  assert.deepEqual(standingTokenOf(home, tokenDigest(claimed.token ?? '')), {
    name: 'laptop',
    createdAt: new Date(T0 + 3).toISOString(),
    user: 'owner',
    mintedBy: 'owner',
  });
  refusedAs(() => claimedNow(home, asked.id, asked.secret, T0 + 4), Conflict);
  assert.deepEqual(
    standingTokens(home).map((t) => t.name),
    ['laptop'],
    'one token for one pairing',
  );
  assert.equal(pairingsListed(home, T0 + 5).pairings[0]?.phase, 'claimed');
  for (const text of atRest()) {
    assert.ok(!text.includes(asked.secret), 'no secret at rest');
    assert.ok(!text.includes(asked.code) && !text.includes(asked.code.replace('-', '')), 'no code at rest');
    assert.ok(!text.includes(claimed.token ?? '-'), 'no token at rest');
  }
});

test("a client's name already a token's is made unique with -2, -3", () => {
  const home = aStore();
  mintStandingToken(home, 'laptop');
  const names = [1, 2].map((i) => {
    const asked = pairingAsked(home, 'laptop', T0 + i);
    pairingApproved(home, asked.code, 'owner', T0 + i);
    const claimed = claimedNow(home, asked.id, asked.secret, T0 + i);
    return 'name' in claimed ? claimed.name : claimed.phase;
  });
  assert.deepEqual(names, ['laptop-2', 'laptop-3']);
});

test('REFUSED: an unknown pairing, a wrong secret, a claim past its time, an approval past it or of no code, a name no token takes', () => {
  const home = aStore();
  const asked = pairingAsked(home, 'laptop', T0);
  refusedAs(() => claimedNow(home, 'nosuch', asked.secret, T0), NotFound);
  refusedAs(() => claimedNow(home, '../x', asked.secret, T0), NotFound);
  refusedAs(() => claimedNow(home, asked.id, `${asked.secret}x`, T0), NotFound);
  refusedAs(() => pairingApproved(home, 'AAAA-AAAA', 'owner', T0), NotFound);
  refusedAs(() => pairingApproved(home, 'not a code', 'owner', T0), NotFound);
  refusedAs(() => pairingApproved(home, asked.code, 'owner', T0 + PAIRING_TTL_MS), Conflict);
  assert.equal(pairingsListed(home, T0 + PAIRING_TTL_MS).pairings[0]?.phase, 'expired');

  const late = pairingAsked(home, 'phone', T0);
  pairingApproved(home, late.code, 'owner', T0 + 1);
  refusedAs(() => claimedNow(home, late.id, late.secret, T0 + PAIRING_TTL_MS), Conflict);
  for (const name of ['', 'a b', '-x', 'x'.repeat(57)]) refusedAs(() => pairingAsked(home, name, T0), Invalid);
  assert.deepEqual(standingTokens(home), [], 'no token was minted');
});

test('a first-visit link is claimed once within its time, its token named board-<day>; the store keeps its digest alone', () => {
  const home = aStore();
  const minted = linkMinted(home, 'http://100.64.0.7:8787/', 'owner', T0);
  const url = new URL(minted.url);
  assert.equal(url.origin, 'http://100.64.0.7:8787');
  const secret = url.searchParams.get('link') ?? '';
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(minted.expiresAt, new Date(T0 + LINK_TTL_MS).toISOString());
  assert.ok(!textsUnder(linksDir(home)).some((t) => t.includes(secret)), 'no secret at rest');
  refusedAs(() => linkNow(home, 'nosuch', T0), NotFound);
  for (const base of ['box:8787', 'ftp://box', 'not a url']) refusedAs(() => linkMinted(home, base, 'owner', T0), Invalid);
  const claimed = linkNow(home, secret, T0 + 1);
  assert.equal(claimed.name, 'board-2026-11-12');
  assert.equal(standingTokenOf(home, tokenDigest(claimed.token))?.name, 'board-2026-11-12');
  assert.ok(!textsUnder(linksDir(home)).some((t) => t.includes(claimed.token)), 'no token at rest');
  refusedAs(() => linkNow(home, secret, T0 + 2), Conflict);
  const lapsed = new URL(linkMinted(home, 'http://127.0.0.1:8787', 'owner', T0).url).searchParams.get('link') ?? '';
  refusedAs(() => linkNow(home, lapsed, T0 + LINK_TTL_MS), Conflict);
  assert.deepEqual(
    standingTokens(home).map((t) => t.name),
    ['board-2026-11-12'],
  );
});

test('a ticket past its time by more than a day is swept as the next is made', () => {
  const home = aStore();
  pairingAsked(home, 'old', T0);
  linkMinted(home, 'http://127.0.0.1:8787', 'owner', T0);
  const later = T0 + PAIRING_TTL_MS + 24 * 60 * 60_000;
  pairingAsked(home, 'new', later);
  linkMinted(home, 'http://127.0.0.1:8787', 'owner', later);
  assert.deepEqual(
    pairingsListed(home, later).pairings.map((p) => p.client),
    ['new'],
  );
  assert.equal(fs.readdirSync(linksDir(home)).length, 1);
});

/** The token door at `home` whose mint is refused, as the token store refuses one it cannot make. */
const refusingMint = (home: string) => {
  const real = Effect.runSync(Effect.provide(Effect.flatMap(TokenDoor, Effect.succeed), tokenDoorAt(home)));
  return Layer.succeed(TokenDoor)({
    ...real,
    standing: { ...real.standing, mintFree: () => Effect.fail(new Conflict({ message: 'refused' })) },
  });
};

test('a claim whose mint is refused spends its ticket: claimed, no token, and a second claim refused', () => {
  const home = aStore();
  const asked = pairingAsked(home, 'laptop', T0);
  pairingApproved(home, asked.code, 'owner', T0 + 1);
  refusedAs(() => Effect.runSync(Effect.provide(pairingClaimed(home, asked.id, asked.secret, T0 + 2), refusingMint(home))), Conflict);
  assert.equal(pairingsListed(home, T0 + 3).pairings[0]?.phase, 'claimed');
  refusedAs(() => claimedNow(home, asked.id, asked.secret, T0 + 4), Conflict);
  const { url } = linkMinted(home, 'http://127.0.0.1:8787', 'owner', T0);
  const secret = new URL(url).searchParams.get('link') ?? '';
  refusedAs(() => Effect.runSync(Effect.provide(linkClaimed(home, secret, T0 + 2), refusingMint(home))), Conflict);
  refusedAs(() => linkNow(home, secret, T0 + 3), Conflict);
  assert.deepEqual(standingTokens(home), []);
});

/** A pairing asked at `T0`, brought to `state`: the moment it is read at, and what a client holds of it. */
function pairingIn(home: string, state: TicketState) {
  const asked = pairingAsked(home, 'laptop', T0);
  const held = { id: asked.id, code: asked.code, secret: asked.secret };
  if (state === 'waiting') return { ...held, readAt: T0 + 1 };
  if (state === 'expired') return { ...held, readAt: T0 + PAIRING_TTL_MS };
  pairingApproved(home, asked.code, 'owner', T0 + 1);
  if (state === 'claimable') return { ...held, readAt: T0 + 2 };
  pairingMarked(home, asked.id, asked.secret, T0 + 2);
  return { ...held, readAt: T0 + 3 };
}

describe('the store writes the moves its machine makes and no other: each event on a pairing in each state leaves it where ticketMove says, or is refused as it says', () => {
  for (const from of Object.keys(TICKET_STANDS) as TicketState[])
    for (const event of Object.keys(TICKET_EVENTS) as TicketEvent[])
      test(`${event} on a pairing in ${from}`, () => {
        const home = aStore();
        const held = pairingIn(home, from);
        const phaseAt = (nowMs: number) => pairingsListed(home, nowMs).pairings[0]?.phase;
        assert.equal(phaseAt(held.readAt), from, 'the pairing stands in the state arranged');
        const move = ticketMove(from, event);
        const bring = () =>
          event === 'approve'
            ? pairingApproved(home, held.code, 'owner', held.readAt)
            : event === 'claim'
              ? pairingMarked(home, held.id, held.secret, held.readAt)
              : undefined;
        const after = event === 'lapse' ? T0 + PAIRING_TTL_MS : held.readAt;
        if (move.kind === 'refused') {
          assert.throws(
            bring,
            (err: Error & { _tag?: string; details?: StatusDetails }) =>
              err._tag === move.as && err.details?.causes?.[0]?.field === (event === 'approve' ? 'code' : 'id'),
          );
          assert.equal(phaseAt(after), from, 'a refused move writes nothing');
          return;
        }
        bring();
        assert.equal(phaseAt(after), move.kind === 'edge' ? move.to : from);
      });
});

/** The secret of the link whose address is `url`. */
const secretOfLink = (url: string) => URL.parse(url)?.searchParams.get('link') ?? '';

/** How many claims' marks `linksDir` of `home` holds. */
const marksIn = (home: string) =>
  fs.existsSync(linksDir(home)) ? fs.readdirSync(linksDir(home)).filter((n) => n.endsWith('.claimed')).length : 0;

describe('a first-visit link is never waiting: a claim of it in each state it reaches is an edge or is refused as ticketMove says', () => {
  const LINK_STATES: readonly TicketState[] = ['claimable', 'claimed', 'expired'];
  for (const from of LINK_STATES)
    test(`claim on a link in ${from}`, () => {
      const home = aStore();
      const secret = secretOfLink(linkMinted(home, 'http://box:8787', 'owner', T0).url);
      const readAt = from === 'expired' ? T0 + LINK_TTL_MS : from === 'claimed' ? T0 + 2 : T0 + 1;
      if (from === 'claimed') linkMarked(home, secret, T0 + 1);
      const marks = marksIn(home);
      const move = ticketMove(from, 'claim');
      if (move.kind === 'refused') {
        assert.throws(
          () => linkMarked(home, secret, readAt),
          (err: Error & { _tag?: string; details?: StatusDetails }) => err._tag === move.as && err.details?.causes?.[0]?.field === 'secret',
        );
        assert.equal(marksIn(home), marks, 'a refused claim writes no mark');
        return;
      }
      assert.deepEqual(linkMarked(home, secret, readAt), { name: 'board-2026-11-12', user: 'owner' });
      assert.equal(marksIn(home), marks + 1);
    });
});

/** Who asks for an upload link in these tests: a user, by a token of theirs. */
const ASKER = { kind: 'user', name: 'ops', token: 'laptop' } as const;

/** An upload link of `acme` made at `T0` in `home`, for `ASKER`. */
const uploadLink = (home: string, base = 'http://box:8787') => uploadLinkMinted(home, base, 'acme', ASKER, T0);

test('an upload link answers who asked for it, once, from the store read afresh; the store keeps its digest alone', () => {
  const home = aStore();
  const link = uploadLink(home);
  const secret = secretOfLink(link.url);
  assert.equal(link.url, `http://box:8787/api/namespaces/acme/files?link=${secret}`);
  assert.equal(link.expiresAt, new Date(T0 + UPLOAD_LINK_TTL_MS).toISOString());
  const [name] = fs.readdirSync(uploadLinksDir(home));
  assert.equal(name, `${tokenDigest(secret)}.json`);
  assert.ok(!textsUnder(uploadLinksDir(home)).some((t) => t.includes(secret)), 'no secret at rest');
  assert.deepEqual(uploadLinkClaimed(home, secret, 'acme', T0 + 1), ASKER);
  assert.deepEqual(
    refusedAs(() => uploadLinkClaimed(home, secret, 'acme', T0 + 2), Conflict),
    { kind: 'User', name: 'ops', causes: [{ reason: 'FieldValueInvalid', field: 'link' }] },
  );
});

test('REFUSED: of two claims of an upload link that both read it unclaimed, the second to mark it', () => {
  const home = aStore();
  const secret = secretOfLink(uploadLink(home).url);
  const mark = path.join(uploadLinksDir(home), `${tokenDigest(secret)}.claimed`);
  fs.symlinkSync(path.join(home, 'elsewhere'), mark);
  assert.equal(fs.existsSync(mark), false, 'the mark reads as none, as it did to the claim that came second');
  refusedAs(() => uploadLinkClaimed(home, secret, 'acme', T0 + 1), Conflict);
});

test('REFUSED: an upload link sent to another namespace stays claimable; a lapsed one and an unknown secret', () => {
  const home = aStore();
  const secret = secretOfLink(uploadLink(home).url);
  assert.deepEqual(refusedAs(() => uploadLinkClaimed(home, secret, 'other', T0 + 1), Forbidden)?.causes, [
    { reason: 'OtherFactory', field: 'link' },
  ]);
  assert.deepEqual(refusedAs(() => uploadLinkClaimed(home, 'nosuch', 'acme', T0 + 1), NotFound)?.causes, [
    { reason: 'FieldValueNotFound', field: 'link' },
  ]);
  refusedAs(() => uploadLinkClaimed(home, secret, 'acme', T0 + UPLOAD_LINK_TTL_MS), Conflict);
  assert.deepEqual(uploadLinkClaimed(home, secret, 'acme', T0 + 2), ASKER);
});

test('an upload link past its time by more than a day is swept, its mark with it, as the next is made', () => {
  const home = aStore();
  uploadLinkClaimed(home, secretOfLink(uploadLink(home).url), 'acme', T0 + 1);
  assert.equal(fs.readdirSync(uploadLinksDir(home)).length, 2);
  uploadLinkMinted(home, 'http://box:8787', 'acme', ASKER, T0 + UPLOAD_LINK_TTL_MS + 24 * 60 * 60_000);
  assert.equal(fs.readdirSync(uploadLinksDir(home)).length, 1);
});

test("an upload link's command keeps its url one quoted word where the base holds a quote; REFUSED: a base that is no http address", () => {
  const home = aStore();
  const { command, url } = uploadLink(home, "http://box:8787/it's");
  assert.equal(command.split("'").length - 1, 4, command);
  assert.ok(command.endsWith(` '${url.replace("it's", 'it%27s')}'`), command);
  for (const base of ['box:8787', 'ftp://box', 'not a url'])
    assert.deepEqual(refusedAs(() => uploadLink(home, base), Invalid)?.causes, [{ reason: 'FieldValueInvalid', field: 'base' }]);
});

test("an export link is claimed once, for its factory alone, and an upload's claim does not know it", () => {
  const home = aStore();
  const { url } = exportLinkMinted(home, 'http://box:8787', 'acme', 'stay', ASKER, T0);
  const secret = secretOfLink(url);
  assert.equal(url, `http://box:8787/api/factories/acme/export?cards=stay&link=${secret}`);
  assert.ok(!textsUnder(exportLinksDir(home)).some((t) => t.includes(secret)), 'no secret at rest');
  refusedAs(() => uploadLinkClaimed(home, secret, 'acme', T0 + 1), NotFound);
  refusedAs(() => exportLinkClaimed(home, secret, 'other', T0 + 1), Forbidden);
  assert.deepEqual(exportLinkClaimed(home, secret, 'acme', T0 + 1), ASKER);
  refusedAs(() => exportLinkClaimed(home, secret, 'acme', T0 + 1), Conflict);
});

test('an export link past its time by more than a day is swept, its mark with it, as the next is made', () => {
  const home = aStore();
  const minted = (nowMs: number) => exportLinkMinted(home, 'http://box:8787', 'acme', undefined, ASKER, nowMs);
  exportLinkClaimed(home, secretOfLink(minted(T0).url), 'acme', T0 + 1);
  assert.equal(fs.readdirSync(exportLinksDir(home)).length, 2);
  minted(T0 + UPLOAD_LINK_TTL_MS + 24 * 60 * 60_000);
  assert.equal(fs.readdirSync(exportLinksDir(home)).length, 1);
});

/** The files among `sources`, each a path and its text, that name the folders of tickets and are not the store's own. */
const namesTheFolders = (sources: ReadonlyMap<string, string>) =>
  [...sources]
    .filter(
      ([file, text]) => file !== 'pairing/pairing.store.ts' && /\b(?:pairingsDir|linksDir|uploadLinksDir|exportLinksDir)\(/.test(text),
    )
    .map(([file]) => file);

test("no file of src but the store's own names the folders of tickets, so nothing else can write them; REFUSED: a verb planted that does", () => {
  const src = path.join(import.meta.dirname, '..');
  const sources = new Map(
    fs
      .readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map((file) => [file.split(path.sep).join('/'), fs.readFileSync(path.join(src, file), 'utf8')] as const),
  );
  assert.ok(sources.has('pairing/pairing.store.ts'), 'the store is among the files read');
  assert.deepEqual(namesTheFolders(sources), []);
  const planted = new Map([...sources, ['pairing/eager.verb.ts', 'fs.rmSync(pairingsDir(home));'] as const]);
  assert.deepEqual(namesTheFolders(planted), ['pairing/eager.verb.ts']);
});
