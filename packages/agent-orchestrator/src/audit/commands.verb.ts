/**
 * `nemia audit`, an entry of the command table: the writes the api recorded, read through the Audit door by user and since when. Served by
 * the api's `audit` group, whose endpoint is the owner's alone (the roles refuse every other caller). In process it reads the same store.
 */
import { AUDIT_WORDS, sinceOf, type AuditEventList } from 'objects';
import type { Args } from '../command/command.ts';
import type { Served } from '../command/entry.verb.ts';
import { checked } from '../command/entry.verb.ts';
import { Effect } from 'effect';
import { auditRead } from './audit.verb.ts';

/** A text argument, or undefined where it was not given. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : undefined);

/** `nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]`: the record, newest first. */
export const AUDIT: Served<AuditEventList> = {
  ...AUDIT_WORDS,
  handler: (args: Args) =>
    Effect.gen(function* () {
      yield* checked(AUDIT_WORDS.check(args));
      const since = textOf(args, 'since');
      const limit = textOf(args, 'limit');
      return yield* auditRead({
        user: textOf(args, 'user'),
        since: since === undefined ? textOf(args, 'sinceTime') : sinceOf(since, new Date()),
        limit: limit === undefined ? null : Number(limit),
      });
    }),
};

/** The audit command, in the order `nemia`'s help lists it. */
export const AUDIT_COMMANDS: readonly Served[] = [AUDIT] as readonly Served[];
