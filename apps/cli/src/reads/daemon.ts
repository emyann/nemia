/**
 * `nemia daemon [--include <parts>] [--last <n>] [--json]`, a read of the client's own: where the daemon of the store the context in use
 * names stands, asked of its api (`GET /api/daemon`), started on demand under this machine's context as any read is (`asked`). It prints
 * the lease's line, or, with `--json`, its state, its holder's kind, its pid and the url it serves at, as one JSON line. `--include` asks
 * more of the same read: `quota` (the subscription's quota, a line a window), `ceilings` (the run slots) and `passes` (the recent passes of
 * the tick, the last `--last` of them), each printed after the line as the api answers it; with `--json`, the whole answer. Its help is the
 * old path's, which keeps `daemon` as the starter this client spawns (`src/daemon.ts`).
 */
import type { Daemon, DaemonRead } from 'objects';
import { passesLines } from '../commands/rest/meters.ts';
import { quotaLines } from '../commands/rest/quota.ts';
import { asked } from '../objects.ts';
import { Refused } from '../refused.ts';

/** The verb, as a person types it. */
const DAEMON_VERB = 'daemon';

/** How `nemia daemon` is typed, as its refusals end on it. */
const SHAPE = 'nemia daemon [--include <parts>] [--last <n>] [--json]';

/** What the words after `daemon` ask: the parts, the passes to read, and whether the answer is JSON. */
type Asked = { readonly include: string | undefined; readonly last: string | undefined; readonly json: boolean };

/**
 * The words after `daemon` read as the flags it takes: `--include <parts>` and `--last <n>` (or `--flag=value`), and `--json`; any other
 * word is refused, exit 2, naming its usage.
 * @param args The words typed after `daemon`.
 */
const askedOf = (args: readonly string[]) => {
  let include: string | undefined;
  let last: string | undefined;
  let json = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    const [flag, joined] = arg.split(/=(.*)/s, 2);
    if (flag === '--json') json = true;
    else if (flag === '--include' || flag === '--last') {
      const value = joined ?? args[++i];
      if (value === undefined) throw new Refused(`nemia daemon: ${flag} takes a value: ${SHAPE}.`);
      if (flag === '--include') include = value;
      else last = value;
    } else throw new Refused(`nemia daemon does not take ${arg}: ${SHAPE}.`);
  }
  return { include, last, json } satisfies Asked;
};

/**
 * What `nemia daemon` prints of the daemon part: its line, or, `json`, its state, holder, pid and url as one JSON line.
 * @param answer The daemon part of the api's answer of `GET /api/daemon`.
 * @param json Whether `--json` was typed, which prints the one JSON line.
 */
const daemonLines = (answer: Daemon, json: boolean) =>
  json ? [JSON.stringify({ state: answer.kind, by: answer.by, pid: answer.pid, url: answer.url })] : [answer.line];

/**
 * What `nemia daemon` prints of a read: each part the api answered, in order, as its own lines; the whole answer as JSON where `json` is
 * set and a part beyond the daemon was asked.
 * @param read The api's answer of `GET /api/daemon`.
 * @param json Whether `--json` was typed.
 */
export const daemonRead = (read: DaemonRead, json: boolean) => {
  const { daemon: lease, quota, ceilings, passes } = read;
  if (json && (quota !== undefined || ceilings !== undefined || passes !== undefined)) return [JSON.stringify(read, null, 2)];
  return [
    ...(lease === undefined ? [] : daemonLines(lease, json)),
    ...(quota === undefined ? [] : quotaLines(quota)),
    ...(ceilings === undefined ? [] : [JSON.stringify(ceilings, null, 2)]),
    ...(passes === undefined ? [] : passesLines(passes)),
  ];
};

/**
 * `nemia daemon` on the words after its name: `--include`, `--last` and `--json`, anything else refused, exit 2, naming its usage.
 * @param args The words typed after `daemon`.
 */
export async function daemon(args: readonly string[]) {
  const { include, last, json } = askedOf(args);
  const query = { ...(include === undefined ? {} : { include }), ...(last === undefined ? {} : { last }) };
  const answer = await asked(DAEMON_VERB, (client) => client.server.daemon({ query }));
  for (const line of daemonRead(answer, json)) process.stdout.write(`${line}\n`);
  return 0;
}
