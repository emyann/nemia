/**
 * The record of writes: `nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]` (`audit.list`), the writes
 * the api recorded, newest first, a line each — when, who, the endpoint, what it was aimed at, how it was answered, its take-back and the
 * words given with it — and among them the files of a factory changed outside Nemia, which name nobody; the pages followed until `--limit`
 * lines (50 where none is asked). The api takes it from the owner's token alone.
 */
import {
  actorWords,
  AUDIT_WORDS,
  type Args,
  type AuditEntry,
  type AuditEvent,
  isOutsideEdit,
  LIST_PAGE,
  type OutsideEdit,
  type OutsideEditFile,
  sinceOf,
} from 'objects';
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

/** A file changed outside Nemia: its path, what happened to it where it was not only changed, and its lines added and removed. */
const fileWords = ({ path, change, added, removed }: OutsideEditFile) =>
  [
    path,
    ...(change === 'changed' ? [] : [change]),
    ...(added === undefined || removed === undefined ? [] : [`+${added} -${removed}`]),
  ].join(' ');

/**
 * An edit made outside Nemia as a line: when it was noticed, that it was made outside, the definition and its factory, and each file.
 * @param edit The edit.
 */
const outsideLine = ({ noticedTimestamp, objectRef: { resource, name, namespace }, files }: OutsideEdit) =>
  [
    noticedTimestamp,
    'outside Nemia',
    'changed',
    `${resource}/${name}${namespace === undefined ? '' : ` in ${namespace}`}`,
    files.map(fileWords).join(', '),
  ].join('  ');

/**
 * A write as a line: when, who, verb and endpoint, the object, the status and its outcome, the take-back command or `none`, and the
 * words given with it where some were.
 * @param e The recorded write.
 */
const writeLine = (e: AuditEvent) =>
  [
    e.requestReceivedTimestamp,
    e.actor === undefined ? e.user.username : actorWords(e.actor),
    `${e.verb} ${e.endpoint}`,
    objectWords(e),
    `${e.responseStatus.code} ${e.responseStatus.status}`,
    e.takeBack?.command ?? 'none',
    ...(e.words === undefined ? [] : [JSON.stringify(e.words)]),
  ].join('  ');

/** An entry of the record as a line. */
const lineOf = (entry: AuditEntry) => (isOutsideEdit(entry) ? outsideLine(entry) : writeLine(entry));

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
  said(lines.length ? lines : ['nothing was recorded in this time: nemia audit --since 30d looks back further']);
  return 0;
}
