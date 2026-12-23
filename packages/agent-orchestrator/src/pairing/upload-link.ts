/**
 * An upload link: the ticket (`ticket.ts`) by which a client that holds no token uploads one file to one namespace, as whoever asked for
 * it. What it lets through is `uploadLinkJudged`, proved law by law (`contracts/upload-link.contract.ts`), which the store asks before it
 * marks a claim (`pairing.store.ts`); how long it waits is `UPLOAD_LINK_TTL_MS`, and the command line that sends a file to it
 * `uploadCommand`. A factory's export link is judged by the same rule and waits as long, its namespace the factory's name and
 * `exportCommand` the command line that saves what it reads. Pure.
 */
import type { UploadLinkJudged } from '../../contracts/upload-link.contract.ts';
import { ticketMove } from './ticket.ts';

/** How long an upload link waits for its file, and an export link for its read: ten minutes. */
export const UPLOAD_LINK_TTL_MS = 10 * 60_000;

/**
 * What an upload link does for an upload to `namespace` (contracts/upload-link.contract.ts).
 * @param link The link as the store keeps it, its ticket's state read afresh, or null where it keeps none under that secret.
 * @param namespace The namespace the file is sent to.
 */
export const uploadLinkJudged: UploadLinkJudged = (link, namespace) => {
  if (link === null) return { kind: 'refused', as: 'NotFound' };
  if (link.namespace !== namespace) return { kind: 'refused', as: 'Forbidden' };
  return ticketMove(link.phase, 'claim').kind === 'edge' ? { kind: 'claims' } : { kind: 'refused', as: 'Conflict' };
};

/** `url` as one word between single quotes, a quote in it written `%27`. */
const quoted = (url: string) => `'${url.replaceAll("'", '%27')}'`;

/**
 * The command line that saves what an export link reads as a file, `<path>` standing for it: a refusal leaves no file (`-f`), and the url
 * is read as it is, its brackets no range of curl's (`-g`).
 * @param url The link's url.
 */
export const exportCommand = (url: string) => `curl -g -fsS -o '<path>' ${quoted(url)}`;

/**
 * The command line that sends a file to an upload link, `<path>` standing for the file: curl's form of one part, `file`, the refusal's
 * words printed where it is refused. The url is one word between single quotes, so a quote in it is written `%27`, and read as it is, its
 * brackets no range of curl's (`-g`).
 * @param url The link's url.
 */
export const uploadCommand = (url: string) => `curl -g -sS --fail-with-body -F 'file=@<path>' ${quoted(url)}`;
