/**
 * The commands of pairing and first-visit links, entries of the command table: `nemia pairings ls`, `nemia pairings approve`, `nemia board
 * link` and `nemia open`. Run at the server's shell, the person's own seat, each reads the store's tickets (`pairing.store.ts`); the api
 * serves the same endpoints with handlers of its own, which judge the caller a person before they approve or mint, so each entry is the
 * command line's and links the endpoint the api serves it on. The writes are out of an agent's reach (class `none`): a pairing approved or
 * a link minted ends in a person's token. No command prints a token: a token is minted at a ticket's claim and handed to the client that
 * claims it: by the claims the api serves alone (`pairingClaimed`, `linkClaimed`), which mint it through the token store once the store's
 * tickets have marked the claim.
 *
 * And `upload link` (`UPLOAD_LINK`), which the api alone serves, the MCP port's `upload_link`: a one-use link that uploads a file as
 * whoever asks for it. And the program behind the port's `factory_export` (`factoryExportLinked`): a one-use link that reads a factory's
 * export as whoever asks for it.
 */
import { Clock, Effect, Schema } from 'effect';
import { OPEN_WORDS, OWNER_USER, PAIRINGS_APPROVE_WORDS, PAIRINGS_LS_WORDS } from 'objects';
import type { FactoryExport, FactoryExportLink, LinkMinted, MoveCards, Pairing, PairingClaimed, PairingList, UploadLink } from 'objects';
import type { Args } from '../command/command.ts';
import type { Command, Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { Env } from '../config/config.store.ts';
import { apiUrlOn } from '../daemon/daemon.store.ts';
import { tried } from '../runtime-client.ts';
import { TokenDoor } from '../token/token.store.ts';
import { Conflict } from '../refusal/refusal.ts';
import { fromThrow } from '../door/door.store.ts';
import { factoryExported } from '../factory/move/move.verb.ts';
import {
  exportLinkMinted,
  LinkAsker,
  linkMarked,
  linkMinted,
  pairingApproved,
  pairingMarked,
  pairingsListed,
  uploadLinkMinted,
  type Marked,
} from './pairing.store.ts';

/**
 * A token for the user who approved the ticket, minted at `nowMs` for the claim `marked`, under its name or the first free after it. The
 * mark stays: a mint that is refused, or a ticket that names no user, answers a `Conflict` saying the ticket is spent, naming `next`.
 * @param marked The claim the store marked, whose name the token takes.
 * @param nowMs The time of the claim, in ms since the epoch.
 * @param next The step that gets a new ticket, as a person is told it.
 */
const mintedFor = (marked: Marked, nowMs: number, next: string) =>
  Effect.flatMap(TokenDoor, (door) =>
    marked.user === undefined
      ? Effect.fail(new Error('no user'))
      : door.standing.mintFree(marked.name, marked.user, marked.user, new Date(nowMs)),
  ).pipe(
    Effect.mapError(
      () =>
        new Conflict({
          message: `no token could be minted for this claim, and its ticket is spent: ${next}.`,
          details: { kind: 'User', ...(marked.user === undefined ? {} : { name: marked.user }) },
        }),
    ),
  );

/**
 * The pairing `id` claimed with `secret` at `nowMs`: a pairing that waits for its approval answers its phase alone, and the client asks
 * again; an approved one is marked claimed and a person's token minted for it, named after its client (`-2`, `-3`… where the name is
 * taken), answered this once with its name. Refused: a pairing the store does not keep or a secret not its own (`NotFound`), and one
 * claimed already or past its time (`Conflict`), as is a claim whose mint is refused,
 * which spends its pairing. The api's `POST /api/pairings/:id/claim`.
 * @param home The store's root.
 * @param id The pairing's id.
 * @param secret The secret the client presents, which must be the pairing's own.
 * @param nowMs The time of the claim, in ms since the epoch.
 */
export const pairingClaimed = Effect.fnUntraced(function* (home: string, id: string, secret: string, nowMs: number) {
  const marked = yield* fromThrow(() => pairingMarked(home, id, secret, nowMs));
  if ('phase' in marked) return marked satisfies PairingClaimed;
  return { phase: 'claimed', ...(yield* mintedFor(marked, nowMs, 'ask for a new one, as nemia pair <url> does')) } satisfies PairingClaimed;
});

/**
 * The first-visit link whose secret is `secret` claimed at `nowMs`: marked claimed and a person's token minted for the browser that
 * opened it, named `board-<day>` (`-2`, `-3`… where taken), answered this once with its name, for the board's cookie. Refused: a link the
 * store does not keep (`NotFound`), and one claimed already or past its time (`Conflict`), as is a claim whose mint is refused, which
 * spends its link. The api's `POST /api/links/claim`.
 * @param home The store's root.
 * @param secret The link's secret, as the browser presents it.
 * @param nowMs The time of the claim, in ms since the epoch.
 */
export const linkClaimed = Effect.fnUntraced(function* (home: string, secret: string, nowMs: number) {
  return yield* mintedFor(
    yield* fromThrow(() => linkMarked(home, secret, nowMs)),
    nowMs,
    'nemia open --no-browser, at the server, prints a new one',
  );
});

/** The port the api listens on where nothing says another: the daemon's. */
const API_PORT = 8787;

/** An address as a URL's host takes it: a wildcard as the loopback, an IPv6 one between brackets. */
const hostShown = (address: string) => {
  if (address === '0.0.0.0') return '127.0.0.1';
  if (address === '::') return '[::1]';
  return address.includes(':') ? `[${address}]` : address;
};

/** A url's loopback host, `127.0.0.1` or `[::1]`, at its scheme's end. */
const LOOPBACK_URL_HOST = /^(https?:\/\/)(?:127\.0\.0\.1|\[::1\])(?=[:/]|$)/i;

/**
 * The board's address a first-visit link is printed under where `--base` gives none: where the api ticking the store says it serves (its
 * lease's url: the bound address, or the loopback for every interface), else `http://<NEMIA_BIND or the loopback>:<PORT or 8787>` of
 * `env`. The loopback is named `localhost`, the name a person types on their own machine: the board's cookie is kept per host name, so
 * every link printed on this machine names it alike, and the api takes it (`loopback`, apps/api).
 * @param leaseUrl The url the api ticking the store serves at, off its lease, or undefined where none ticks it.
 * @param env The environment, whose `NEMIA_BIND` and `PORT` are read where no lease says the url.
 */
export const boardBase = (leaseUrl: string | undefined, env: Env) =>
  (leaseUrl ?? `http://${hostShown(env.NEMIA_BIND?.trim() || '127.0.0.1')}:${env.PORT?.trim() || API_PORT}`).replace(
    LOOPBACK_URL_HOST,
    '$1localhost',
  );

/** `nemia pairings ls`. */
const PAIRINGS_LS: Served<PairingList> = {
  ...PAIRINGS_LS_WORDS,
  handler: () => Effect.flatMap(StoreRoot, (home) => tried(() => pairingsListed(home, Date.now()))),
};

/** `nemia pairings approve <code>`. */
const PAIRINGS_APPROVE: Served<Pairing> = {
  ...PAIRINGS_APPROVE_WORDS,
  handler: (args: Args) =>
    Effect.flatMap(StoreRoot, (home) => tried(() => pairingApproved(home, String(args.code ?? ''), OWNER_USER, Date.now()))),
};

/**
 * A first-visit link minted for the store, under `--base` where given, else the board's own address (`boardBase`).
 * @param args The words typed after the command's name, whose `base` is read.
 */
const linkHandler = (args: Args) =>
  Effect.flatMap(StoreRoot, (home) =>
    tried(() =>
      linkMinted(home, typeof args.base === 'string' ? args.base : boardBase(apiUrlOn(home), process.env), OWNER_USER, Date.now()),
    ),
  );

/** `nemia open [--base <url>] [--no-browser]`: a link, which the client opens in this machine's browser or prints. */
const OPEN: Served<LinkMinted> = { ...OPEN_WORDS, handler: linkHandler };

/**
 * What an upload link is asked with: the namespace its file goes to, the address the api is reached at, which its url is made under, and
 * who asks, as whom the file is uploaded.
 */
export const UploadLinkInput = Schema.Struct({ namespace: Schema.String, base: Schema.String, by: LinkAsker });
export type UploadLinkInput = typeof UploadLinkInput.Type;

/**
 * A one-use link that uploads one file to a namespace (`uploadLinkMinted`), which the api alone serves: its url, its lapse and its command.
 */
export const UPLOAD_LINK: Command<UploadLink, UploadLinkInput> = {
  name: 'upload link',
  served: [{ endpoint: 'files.link' }],
  usage: '',
  help: [
    'a one-use link that sends one file, of 64 MiB at most, to a namespace,',
    'for a card (inbox_add, inbox_attach) or a start (start, inbox_start) to',
    'name by the id the upload answers',
  ],
  spec: { positionals: [], flags: [], unknown: (arg) => `an upload link takes no ${arg}.` },
  writes: true,
  class: 'act',
  only: {
    side: 'api',
    why: 'at a shell nothing needs a link: nemia inbox add --file, nemia inbox attach and nemia start --input send each file themselves',
  },
  input: UploadLinkInput,
  handler: Effect.fnUntraced(function* ({ namespace, base, by }: UploadLinkInput) {
    const home = yield* StoreRoot;
    const nowMs = yield* Clock.currentTimeMillis;
    return yield* tried(() => uploadLinkMinted(home, base, namespace, by, nowMs));
  }),
  print: () => [],
};

/**
 * What an export link is asked with: the factory whose export it reads, whether its cards follow it, the address the api is reached at,
 * which its url is made under, and who asks, as whom the export is read.
 */
export type ExportLinkInput = {
  readonly factory: string;
  readonly cards: MoveCards | undefined;
  readonly base: string;
  readonly by: LinkAsker;
};

/**
 * A one-use link that reads a factory's export (`exportLinkMinted`), beside what stays on this store. The export is made first and let go,
 * so whatever the read would refuse is refused here, and no ticket is kept of it.
 * @param input The factory, how its cards go, the address and who asks.
 * @param judged Refuses, by throwing, an export its caller could not answer when the link is read.
 */
export const factoryExportLinked = Effect.fn('factoryExportLinked')(function* (
  { factory, cards, base, by }: ExportLinkInput,
  judged: (exported: FactoryExport) => void,
) {
  const home = yield* StoreRoot;
  const exported = yield* factoryExported(factory, cards === undefined ? {} : { cards });
  yield* fromThrow(() => judged(exported));
  const nowMs = yield* Clock.currentTimeMillis;
  const link = yield* fromThrow(() => exportLinkMinted(home, base, factory, cards, by, nowMs));
  return { ...link, left: exported.left, stays: exported.stays } satisfies FactoryExportLink;
});

/** The pairing commands, in the order `nemia`'s help lists them. */
export const PAIRING_COMMANDS: readonly Served[] = [PAIRINGS_LS, PAIRINGS_APPROVE, OPEN] as readonly Served[];
