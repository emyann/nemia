/**
 * The record of writes: `nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]` (`audit.list`), the writes
 * the api recorded, newest first, a line each — when, who, the endpoint, what it was aimed at, how it was answered, its take-back and the
 * words given with it — the pages followed until `--limit` lines (50 where none is asked). The api takes it from the owner's token alone.
 */
import { actorWords, AUDIT_WORDS, type Args, type AuditEvent, LIST_PAGE, sinceOf } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** How many lines `nemia audit` prints where `--limit` is not given. */
const DEFAULT_LINES = 50;

/** What an entry was aimed at, as `resource/name`, with its step where it names one. */
const objectWords = (e: AuditEvent) => {
  const ref = e.objectRef;
  if (ref === undefined) return '-';
  const named = [ref.resource, ref.name].filter((part) => part !== undefined).join('/');
  return ref.step === undefined ? named : `${named} step ${ref.step}`;
};

/**
 * One entry as a line: when, who, verb and endpoint, the object, the status and its outcome, the take-back command or `none`, and the
 * words given with it where some were.
 * @param e The recorded write.
 */
const lineOf = (e: AuditEvent) =>
  [
    e.requestReceivedTimestamp,
    e.actor === undefined ? e.user.username : actorWords(e.actor),
    `${e.verb} ${e.endpoint}`,
    objectWords(e),
    `${e.responseStatus.code} ${e.responseStatus.status}`,
    e.takeBack?.command ?? 'none',
    ...(e.message === undefined ? [] : [JSON.stringify(e.message)]),
  ].join('  ');

/**
 * `nemia audit`'s runner: the entries, page by page, up to the lines asked.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function audit(args: Args) {
  const user = textArg(args, 'user');
  const duration = textArg(args, 'since');
  const since = duration === undefined ? textArg(args, 'sinceTime') : sinceOf(duration, new Date());
  const most = Number(textArg(args, 'limit') ?? DEFAULT_LINES);
  const lines: string[] = [];
  let next: string | undefined;
  do {
    const limit = String(Math.min(most - lines.length, LIST_PAGE.most));
    const page = await asked(AUDIT_WORDS.name, (c) =>
      c.audit.list({
        query: {
          limit,
          ...(user === undefined ? {} : { user }),
          ...(since === undefined ? {} : { since }),
          ...(next === undefined ? {} : { continue: next }),
        },
      }),
    );
    lines.push(...page.items.map(lineOf));
    next = page.metadata.continue;
  } while (next !== undefined && lines.length < most);
  said(lines.length ? lines : ['no write was recorded in this time: nemia audit --since 30d looks back further']);
  return 0;
}
