/**
 * The store of tickets: a pairing a new client asked for, `<home>/pairings/<id>.json`, a board's first-visit link,
 * `<home>/links/<digest>.json`, a file's upload link, `<home>/upload-links/<digest>.json`, and a factory's export link,
 * `<home>/export-links/<digest>.json`, each single-use and short-lived (`ticket.ts`). A file holds only digests of what was handed out — a
 * pairing's short code and secret; a link is found by its secret's digest — beside the client's name, or the namespace and who asked, and
 * the times: never a code, a secret or a token a reader could present.
 *
 * A pairing is asked with no token (`pairingAsked`), approved by its code from a place already trusted (`pairingApproved`), and claimed
 * with its secret (`pairingClaimed`); a link is minted by the person (`linkMinted`) and claimed by the browser that opens it
 * (`linkClaimed`). A claim marks its ticket claimed by an exclusive write, `<id>.claimed` beside the record (`pairingMarked`,
 * `linkMarked`), before its token is minted, so two claims at once mint one token. The mark stays once taken: a claim whose mint is
 * refused has spent its ticket, which stays claimed with no token, and the client asks for a new one. The mint is the token store's,
 * done by the claims of
 * `commands.verb.ts` once the mark is taken: no store file imports another but the tree's (`test/boundary.test.ts`).
 *
 * An upload link is made for a caller who may upload (`uploadLinkMinted`) and claimed by the upload it lets through
 * (`uploadLinkClaimed`), marked the same way. Its claim mints no token: it answers who asked for the link, whom the upload is made as. An
 * export link is the same ticket for one read of a factory's export (`exportLinkMinted`, `exportLinkClaimed`), bound to the factory by
 * its name; each use keeps its links in a folder of its own, so neither claims the other's.
 *
 * Each write asks `ticketMove` (`ticket.ts`) first, with the state read afresh from the files: a refusal is thrown, a move that stays
 * answers as it stands, and only an edge writes. An upload or export link's claim asks `uploadLinkJudged` (`upload-link.ts`), which reads
 * the ticket's state beside the namespace it is bound to, and lets through only a ticket that can be claimed.
 *
 * Rooted: every function takes the store's root as `home`, first, with no default (`test/root-given.test.ts`), and its clock as `nowMs`.
 * Refusals are thrown: `NotFound` for a ticket the store does not keep or a wrong secret, `Conflict` for one claimed already or past its
 * time, `Forbidden` for an upload or export link sent to another namespace or factory, `Invalid` for a client's name no token would take
 * or a base that is no address.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import type { MoveCards, TicketState } from 'objects';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { codeRead, codeShown, LINK_TTL_MS, PAIRING_TTL_MS, shortCode, TICKET_STANDS, ticketMove, ticketState } from './ticket.ts';
import { exportCommand, UPLOAD_LINK_TTL_MS, uploadCommand, uploadLinkJudged } from './upload-link.ts';

/** The longest client's name a pairing takes: a token's name, 63 at most, with room for the suffix that makes it unique. */
const CLIENT_NAME_MAX = 56;

/** A client's name a pairing takes: a name a person's token takes, `CLIENT_NAME_MAX` at most. */
const CLIENT_NAME = new RegExp(`^[A-Za-z0-9][A-Za-z0-9._-]{0,${CLIENT_NAME_MAX - 1}}$`);

/**
 * The digest a code or a secret is kept and found by: its sha-256, in hex.
 * @param text The code or the secret.
 */
const ticketDigest = (text: string) => crypto.createHash('sha256').update(text).digest('hex');

/** How long a ticket's files are kept past its time, for the list: a day. */
const KEPT_MS = 24 * 60 * 60_000;

/**
 * The folder of pairings, under the store `home`.
 * @param home The store's root.
 */
export const pairingsDir = (home: string) => path.join(home, 'pairings');

/**
 * The folder of first-visit links, under the store `home`.
 * @param home The store's root.
 */
export const linksDir = (home: string) => path.join(home, 'links');

/**
 * The folder of upload links, under the store `home`.
 * @param home The store's root.
 */
export const uploadLinksDir = (home: string) => path.join(home, 'upload-links');

/**
 * The folder of export links, under the store `home`.
 * @param home The store's root.
 */
export const exportLinksDir = (home: string) => path.join(home, 'export-links');

/** What a pairing's file holds: its id, the client's name, the digests of its code and its secret, and its times in ms. */
const PairingFiled = Schema.Struct({
  id: Schema.String,
  client: Schema.String,
  codeDigest: Schema.String,
  secretDigest: Schema.String,
  createdAtMs: Schema.Number,
  ttlMs: Schema.Number,
  approvedAtMs: Schema.optionalKey(Schema.Number),
  approvedBy: Schema.optionalKey(Schema.String),
});
type PairingFiled = typeof PairingFiled.Type;

/** What a link's file holds: its times in ms. Its secret's digest is its file's name. */
const LinkFiled = Schema.Struct({ createdAtMs: Schema.Number, ttlMs: Schema.Number, by: Schema.optionalKey(Schema.String) });
type LinkFiled = typeof LinkFiled.Type;

/** The times every ticket's file holds, whatever else it does: what a sweep reads of it. */
const TimesFiled = Schema.Struct({ createdAtMs: Schema.Number, ttlMs: Schema.Number });

/** A name an agent's session may have or not. */
const NameOrNone = Schema.optionalKey(Schema.NullOr(Schema.String));

/**
 * Who asked for an upload or export link, as its file keeps it: a user by its name, with its token's name, or an agent's session by what
 * the roles and the record of a write read of it. The caller of the request the link lets through.
 */
export const LinkAsker = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('user'), name: Schema.String, token: NameOrNone }),
  Schema.Struct({
    kind: Schema.Literal('agent'),
    agent: Schema.String,
    factory: Schema.NullOr(Schema.String),
    run: NameOrNone,
    step: NameOrNone,
    workflow: NameOrNone,
    holds: Schema.optionalKey(Schema.Literals(['agent', 'step', 'program'])),
  }),
]);
export type LinkAsker = typeof LinkAsker.Type;

/**
 * What an upload or export link's file holds: its times in ms, its namespace (an export's factory) and who asked. Its secret's digest is
 * its file's name.
 */
const UploadLinkFiled = Schema.Struct({ ...TimesFiled.fields, namespace: Schema.String, by: LinkAsker });
type UploadLinkFiled = typeof UploadLinkFiled.Type;

/** What a claim's mark holds: when the ticket was claimed. */
const ClaimFiled = Schema.Struct({ claimedAtMs: Schema.Number });

/** An id a pairing is filed under: what `pairingAsked` makes, letters, digits, `_` and `-`. */
const PAIRING_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A pairing's file read, or none where its text does not decode as one. */
const pairingIn = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(PairingFiled))(text));

/** A link's file read, or none where its text does not decode as one. */
const linkIn = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(LinkFiled))(text));

/** An upload link's file read, or none where its text does not decode as one. */
const uploadLinkIn = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(UploadLinkFiled))(text));

/** A ticket's times read off its file, whichever kind it is, or none where its text does not hold them. */
const timesIn = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(TimesFiled))(text));

/** A claim's mark read, or none where its text does not decode as one. */
const claimIn = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(ClaimFiled))(text));

/** The text of `file`, or undefined where there is none. */
function textOf(file: string) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

/** The file `record` is kept in, written whole, readable by its owner alone in a folder its owner alone opens. */
function filed(file: string, record: object) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeWhole(file, `${JSON.stringify(record)}\n`, { mode: 0o600 });
}

/** The mark of a ticket's claim, beside its record. */
const markOf = (file: string) => file.replace(/\.json$/, '.claimed');

/** When the ticket kept in `file` was claimed, off its mark, or undefined where it was not. */
const claimedAt = (file: string) => {
  const text = textOf(markOf(file));
  if (text === undefined) return undefined;
  return claimIn(text)?.claimedAtMs ?? 0;
};

/**
 * Marks the ticket kept in `file` claimed at `nowMs`, by a write that fails where the mark is there already: only one claim of a ticket
 * gets past it. Refused (`Conflict`) where another claim got there first.
 */
function marked(file: string, nowMs: number, field: string, user?: string) {
  try {
    fs.writeFileSync(markOf(file), `${JSON.stringify({ claimedAtMs: nowMs })}\n`, { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST')
      throw new Conflict({
        message: 'this ticket was claimed already, and is claimed once: ask for a new one.',
        details: {
          ...(user === undefined ? {} : { kind: 'User', name: user }),
          causes: [{ reason: 'FieldValueInvalid', field }],
        },
      });
    throw err;
  }
}

/** Whether the digests `a` and `b` are the same, compared in constant time. */
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** A new secret: 32 random bytes in base64url. */
const secretNew = () => crypto.randomBytes(32).toString('base64url');

/** An ISO date of the ms `ms`. */
const iso = (ms: number) => new Date(ms).toISOString();

/** The ticket a pairing is, as `ticketState` reads it: it needs an approval. */
const pairingTicket = (p: PairingFiled, claimed: number | undefined) => ({
  createdAtMs: p.createdAtMs,
  ttlMs: p.ttlMs,
  needsApproval: true,
  ...(p.approvedAtMs !== undefined ? { approvedAtMs: p.approvedAtMs } : {}),
  ...(claimed !== undefined ? { claimedAtMs: claimed } : {}),
});

/** The file of the pairing `id`, under the store `home`. */
const pairingFile = (home: string, id: string) => path.join(pairingsDir(home), `${id}.json`);

/** Every pairing the store keeps, with its file and its claim; one whose file does not read is left out. */
function pairingsKept(home: string) {
  const dir = pairingsDir(home);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json') && !name.startsWith('.'))
    .flatMap((name) => {
      const file = path.join(dir, name);
      const text = textOf(file);
      const pairing = text === undefined ? undefined : pairingIn(text);
      return pairing === undefined ? [] : [{ file, pairing, claimed: claimedAt(file) }];
    });
}

/** Removes the files of every ticket in `dir` whose time ended more than `KEPT_MS` before `nowMs`, claimed or not. */
function swept(dir: string, nowMs: number) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && !n.startsWith('.'))) {
    const file = path.join(dir, name);
    const text = textOf(file);
    const times = text === undefined ? undefined : timesIn(text);
    if (times !== undefined && nowMs >= times.createdAtMs + times.ttlMs + KEPT_MS) {
      fs.rmSync(markOf(file), { force: true });
      fs.rmSync(file, { force: true });
    }
  }
}

/** The pairing as the list shows it: never its code nor its secret. */
const pairingShown = (p: PairingFiled, claimed: number | undefined, nowMs: number) => ({
  id: p.id,
  client: p.client,
  phase: ticketState(pairingTicket(p, claimed), nowMs),
  createdAt: iso(p.createdAtMs),
  expiresAt: iso(p.createdAtMs + p.ttlMs),
});

/**
 * A pairing asked for by the client `client` at `nowMs`: its id, its short code (shown `XXXX-XXXX`), its secret, each answered this once,
 * and when it lapses. The store keeps the digests of the code and the secret. Refused (`Invalid`): a client's name no token takes.
 * @param home The store's root.
 * @param client The client's name, which its token is to be named after.
 * @param nowMs The time it is asked at, in ms since the epoch.
 */
export function pairingAsked(home: string, client: string, nowMs: number) {
  if (!CLIENT_NAME.test(client))
    throw new Invalid({
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'client' }] },
      message: `a pairing takes the client's name in letters, digits, \`.\`, \`_\` or \`-\`, starting with a letter or a digit, ${CLIENT_NAME_MAX} at most, and \`${client}\` is not one: name it for the machine, as nemia pair <url> --name laptop.`,
    });
  swept(pairingsDir(home), nowMs);
  const id = crypto.randomBytes(12).toString('base64url');
  const code = shortCode();
  const secret = secretNew();
  const record: PairingFiled = {
    id,
    client,
    codeDigest: ticketDigest(code),
    secretDigest: ticketDigest(secret),
    createdAtMs: nowMs,
    ttlMs: PAIRING_TTL_MS,
  };
  filed(pairingFile(home, id), record);
  return { id, code: codeShown(code), secret, expiresAt: iso(nowMs + PAIRING_TTL_MS) };
}

/**
 * A ticket's claim marked: the name its token is to be minted under, and the user who approved the ticket, whose token it is (none for a
 * ticket made before tickets kept it). The mark is never taken back: a refused mint spends the ticket.
 */
export type Marked = { readonly name: string; readonly user: string | undefined };

/** The mark of the ticket kept in `file` taken at `nowMs` (`marked`), for a token named `name` of the user `user` who approved it. */
const markTaken = (file: string, name: string, user: string | undefined, nowMs: number, field: string) => {
  marked(file, nowMs, field, user);
  return { name, user } satisfies Marked;
};

/**
 * The pairing `id`'s claim with `secret` at `nowMs`, marked: a pairing that waits for its approval answers its phase alone, and the
 * client asks again; an approved one is marked claimed, its token to be minted under its client's name. Refused: a pairing the store
 * does not keep or a secret not its own (`NotFound`), and one claimed already or past its time (`Conflict`).
 * @param home The store's root.
 * @param id The pairing's id.
 * @param secret The secret the client presents, which must be the pairing's own.
 * @param nowMs The time of the claim, in ms since the epoch.
 */
export function pairingMarked(home: string, id: string, secret: string, nowMs: number) {
  const file = PAIRING_ID.test(id) ? pairingFile(home, id) : undefined;
  const text = file === undefined ? undefined : textOf(file);
  const pairing = text === undefined ? undefined : pairingIn(text);
  if (file === undefined || pairing === undefined || !same(pairing.secretDigest, ticketDigest(secret)))
    throw new NotFound({
      message: `no pairing ${id} is kept with that secret: ask for a new one, as nemia pair <url> does.`,
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'id' }] },
    });
  const phase = ticketState(pairingTicket(pairing, claimedAt(file)), nowMs);
  const move = ticketMove(phase, 'claim');
  if (move.kind === 'refused')
    throw claimRefusal(phase, 'pairing', 'ask for a new one, as nemia pair <url> does', 'id', pairing.approvedBy);
  if (move.kind === 'stays') return { phase: 'waiting' as const };
  return markTaken(file, pairing.client, pairing.approvedBy, nowMs, 'id');
}

/** The refusal of a claim of a ticket of `kind` that stands `phase`, naming `next`. */
const claimRefusal = (phase: TicketState, kind: string, next: string, field: string, user?: string) =>
  new Conflict({
    message: `this ${kind} ${TICKET_STANDS[phase]}: ${next}.`,
    details: {
      ...(user === undefined ? {} : { kind: 'User', name: user }),
      causes: [{ reason: 'FieldValueInvalid', field }],
    },
  });

/**
 * The pairings the store keeps at `nowMs`, newest first: each its id, client, phase and times, never its code nor its secret.
 * @param home The store's root.
 * @param nowMs The time it is read at, in ms since the epoch.
 */
export function pairingsListed(home: string, nowMs: number) {
  return {
    pairings: pairingsKept(home)
      .sort((a, b) => b.pairing.createdAtMs - a.pairing.createdAtMs)
      .map(({ pairing, claimed }) => pairingShown(pairing, claimed, nowMs)),
  };
}

/**
 * The pairing whose short code is `code` (`XXXX-XXXX`, in either case, with or without its dash) approved at `nowMs`: its client may
 * claim its token from then on. One approved already is answered as it stands. Refused: no pairing kept under that code (`NotFound`), and
 * one past its time or claimed already (`Conflict`).
 * @param home The store's root.
 * @param code The short code as the person typed it.
 * @param user The user who approves: the token the client claims signs in this user.
 * @param nowMs The time of the approval, in ms since the epoch.
 */
export function pairingApproved(home: string, code: string, user: string, nowMs: number) {
  const read = codeRead(code);
  const digest = read === undefined ? undefined : ticketDigest(read);
  const found = digest === undefined ? undefined : pairingsKept(home).find(({ pairing }) => same(pairing.codeDigest, digest));
  if (found === undefined)
    throw new NotFound({
      message: `no pairing waits under the code ${code}: read the code the client shows, or nemia pairings ls lists the pairings kept.`,
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'code' }] },
    });
  const { file, pairing, claimed } = found;
  const phase = ticketState(pairingTicket(pairing, claimed), nowMs);
  const move = ticketMove(phase, 'approve');
  if (move.kind === 'refused')
    throw claimRefusal(phase, 'pairing', 'the client asks for a new one, as nemia pair <url> does, and shows its new code', 'code', user);
  if (move.kind === 'stays') return pairingShown(pairing, claimed, nowMs);
  const approved: PairingFiled = { ...pairing, approvedAtMs: nowMs, approvedBy: user };
  filed(file, approved);
  return pairingShown(approved, claimed, nowMs);
}

/**
 * `base`, the address a link is made under, less the slashes it ends with. Refused (`Invalid`), saying `words`: no http or https address.
 */
const baseRead = (base: string, words: string) => {
  if (!/^https?:$/.test(URL.parse(base)?.protocol ?? ''))
    throw new Invalid({ details: { causes: [{ reason: 'FieldValueInvalid', field: 'base' }] }, message: words });
  return base.replace(/\/+$/, '');
};

/** The file of the link whose secret's digest is `digest`, under the store `home`. */
const linkFile = (home: string, digest: string) => path.join(linksDir(home), `${digest}.json`);

/**
 * A first-visit link minted at `nowMs`: the board's address `base` with the link's secret (`<base>/?link=<secret>`), answered this once,
 * and when it lapses. The store keeps the secret's digest alone, as the link's file's name. Refused (`Invalid`): a base that is no
 * http or https address.
 * @param home The store's root.
 * @param base The board's address the link is printed under.
 * @param user The user who mints it: the token its claim mints signs in this user.
 * @param nowMs The time it is minted at, in ms since the epoch.
 */
export function linkMinted(home: string, base: string, user: string, nowMs: number) {
  const under = baseRead(
    base,
    `a first-visit link is printed under the board's http or https address, and ${base} is none: --base http://<host>:<port>, as --base http://box:8787.`,
  );
  swept(linksDir(home), nowMs);
  const secret = secretNew();
  filed(linkFile(home, ticketDigest(secret)), { createdAtMs: nowMs, ttlMs: LINK_TTL_MS, by: user } satisfies LinkFiled);
  return { url: `${under}/?link=${secret}`, expiresAt: iso(nowMs + LINK_TTL_MS) };
}

/** The name a first-visit link's token takes: `board-` and the day it was claimed, `board-<yyyy-mm-dd>`. */
const boardName = (nowMs: number) => `board-${iso(nowMs).slice(0, 10)}`;

/**
 * The claim of the first-visit link whose secret is `secret` at `nowMs`, marked: its token to be minted for the browser that opened it,
 * named `board-<day>`. Refused: a link the store does not keep (`NotFound`), and one claimed already or past its time (`Conflict`).
 * @param home The store's root.
 * @param secret The link's secret, as the browser presents it.
 * @param nowMs The time of the claim, in ms since the epoch.
 */
export function linkMarked(home: string, secret: string, nowMs: number) {
  const file = linkFile(home, ticketDigest(secret));
  const text = textOf(file);
  const link = text === undefined ? undefined : linkIn(text);
  if (link === undefined)
    throw new NotFound({
      message: 'no first-visit link is kept under that secret: nemia open --no-browser, at the server, prints a new one.',
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'secret' }] },
    });
  const phase = ticketState({ createdAtMs: link.createdAtMs, ttlMs: link.ttlMs, needsApproval: false, ...claimedOf(file) }, nowMs);
  if (ticketMove(phase, 'claim').kind !== 'edge')
    throw claimRefusal(phase, 'first-visit link', 'nemia open --no-browser, at the server, prints a new one', 'secret', link.by);
  return markTaken(file, boardName(nowMs), link.by, nowMs, 'secret');
}

/** The ticket's claim kept in `file`, as `Ticket` takes it: none where it was not claimed. */
const claimedOf = (file: string) => {
  const at = claimedAt(file);
  return at === undefined ? {} : { claimedAtMs: at };
};

/** The two uses of a link that stands in for a token: a file's upload to a namespace, and a read of a factory's export. */
type LinkUse = 'upload' | 'export';

/** The folder each use's links are kept in, and what a refusal of one says: its name, what did not happen, and what to do next. */
const LINK_USES: Readonly<
  Record<LinkUse, { readonly dir: (home: string) => string; readonly name: string; readonly lost: string; readonly next: string }>
> = {
  upload: {
    dir: uploadLinksDir,
    name: 'upload link',
    lost: 'nothing was kept of the file',
    next: 'ask for another, with the tool upload_link or POST /api/namespaces/<namespace>/files/link, and send the file to it once',
  },
  export: {
    dir: exportLinksDir,
    name: 'export link',
    lost: 'nothing was read of the factory',
    next: 'ask for another, with the tool factory_export or POST /api/factories/<name>/export/link, and read it once',
  },
};

/** The file of the link of `use` whose secret's digest is `digest`, under the store `home`. */
const standInFile = (home: string, use: LinkUse, digest: string) => path.join(LINK_USES[use].dir(home), `${digest}.json`);

/**
 * A link of `use` made at `nowMs` for `by`, bound to `namespace`, filed under its secret's digest alone, the lapsed ones of its use swept:
 * the address it is made under, its secret and when it lapses. Refused (`Invalid`): a base that is no http or https address.
 */
function standInMinted(home: string, use: LinkUse, base: string, namespace: string, by: LinkAsker, nowMs: number) {
  const under = baseRead(
    base,
    `an ${LINK_USES[use].name} is made under the http or https address you reach this api at, and ${base} is none: give base as http://<host>:<port>, or leave it out.`,
  );
  swept(LINK_USES[use].dir(home), nowMs);
  const secret = secretNew();
  const record: UploadLinkFiled = { createdAtMs: nowMs, ttlMs: UPLOAD_LINK_TTL_MS, namespace, by: Schema.decodeSync(LinkAsker)(by) };
  filed(standInFile(home, use, ticketDigest(secret)), record);
  return { under, secret, expiresAt: iso(nowMs + UPLOAD_LINK_TTL_MS) };
}

/**
 * The claim of the link of `use` whose secret is `secret` by a request to `namespace` at `nowMs`, marked: who asked for the link. Refused
 * as `uploadLinkJudged` says, a link of another use being one this use does not keep.
 */
function standInClaimed(home: string, use: LinkUse, secret: string, namespace: string, nowMs: number) {
  const { name, lost, next } = LINK_USES[use];
  const file = standInFile(home, use, ticketDigest(secret));
  const text = textOf(file);
  const link = text === undefined ? undefined : uploadLinkIn(text);
  const unknown = () =>
    new NotFound({
      message: `no ${name} is kept under that secret, and ${lost}: ${next}.`,
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'link' }] },
    });
  if (link === undefined) throw unknown();
  const phase = ticketState({ createdAtMs: link.createdAtMs, ttlMs: link.ttlMs, needsApproval: false, ...claimedOf(file) }, nowMs);
  const judged = uploadLinkJudged({ namespace: link.namespace, phase }, namespace);
  const user = link.by.kind === 'user' ? link.by.name : undefined;
  if (judged.kind === 'refused') {
    if (judged.as === 'NotFound') throw unknown();
    if (judged.as === 'Conflict') throw claimRefusal(phase, name, `${lost}; ${next}`, 'link', user);
    throw new Forbidden({
      message: `this ${name} was not made for ${namespace}, and ${lost}: use the url as it was answered, or ask for a link of ${namespace}'s own.`,
      details: { causes: [{ reason: 'OtherFactory', field: 'link' }] },
    });
  }
  marked(file, nowMs, 'link', user);
  return link.by;
}

/**
 * An upload link made at `nowMs` for `by` to send one file to `namespace`: its url under `base`, which carries its secret and is answered
 * this once, when it lapses, and the command line that sends a file to it. The store keeps the secret's digest alone, as the link's file's
 * name. Refused (`Invalid`): a base that is no http or https address.
 * @param home The store's root.
 * @param base The address the api is reached at, which the url is made under.
 * @param namespace The one namespace the file may be sent to.
 * @param by Who asks: the upload is made as them.
 * @param nowMs The time it is made at, in ms since the epoch.
 */
export function uploadLinkMinted(home: string, base: string, namespace: string, by: LinkAsker, nowMs: number) {
  const { under, secret, expiresAt } = standInMinted(home, 'upload', base, namespace, by, nowMs);
  const url = `${under}/api/namespaces/${encodeURIComponent(namespace)}/files?link=${secret}`;
  return { url, expiresAt, command: uploadCommand(url) };
}

/**
 * The claim of the upload link whose secret is `secret` by an upload to `namespace` at `nowMs`, marked: who asked for the link, whom the
 * upload is made as. Refused: a link the store does not keep (`NotFound`), one made for another namespace, which stays as it was
 * (`Forbidden`), and one claimed already or past its time (`Conflict`).
 * @param home The store's root.
 * @param secret The link's secret, as the upload presents it.
 * @param namespace The namespace the file is sent to.
 * @param nowMs The time of the claim, in ms since the epoch.
 */
export const uploadLinkClaimed = (home: string, secret: string, namespace: string, nowMs: number) =>
  standInClaimed(home, 'upload', secret, namespace, nowMs);

/**
 * An export link made at `nowMs` for `by` to read the export of `factory` once: its url under `base`, which carries its secret and is
 * answered this once, when it lapses, and the command line that saves the export as a file. Refused (`Invalid`): a base that is no http or
 * https address.
 * @param home The store's root.
 * @param base The address the api is reached at, which the url is made under.
 * @param factory The one factory whose export it reads.
 * @param cards Whether the factory's cards follow it, as the url asks the export; undefined where the caller did not say.
 * @param by Who asks: the export is read as them.
 * @param nowMs The time it is made at, in ms since the epoch.
 */
export function exportLinkMinted(home: string, base: string, factory: string, cards: MoveCards | undefined, by: LinkAsker, nowMs: number) {
  const { under, secret, expiresAt } = standInMinted(home, 'export', base, factory, by, nowMs);
  const asked = cards === undefined ? '' : `cards=${cards}&`;
  const url = `${under}/api/factories/${encodeURIComponent(factory)}/export?${asked}link=${secret}`;
  return { url, expiresAt, command: exportCommand(url) };
}

/**
 * The claim of the export link whose secret is `secret` by a read of the export of `factory` at `nowMs`, marked: who asked for the link,
 * whom the export is read as. Refused as an upload link's claim is (`uploadLinkClaimed`), the factory in the namespace's place.
 * @param home The store's root.
 * @param secret The link's secret, as the read presents it.
 * @param factory The factory whose export is read.
 * @param nowMs The time of the claim, in ms since the epoch.
 */
export const exportLinkClaimed = (home: string, secret: string, factory: string, nowMs: number) =>
  standInClaimed(home, 'export', secret, factory, nowMs);
