/**
 * The words of the rest of the store's verbs: logs, concluded, stats, status, memory, passes, series, quota, the server's and the
 * store's own reads (server version, server upgrades, repository, store, milestones), subscribe, unsubscribe,
 * the chat's speakers, the pairings and the board's link, a proposal approved or declined, and the person's tokens. Cut by concept
 * into the files beside this one (`commands-rest-<concept>.ts`), which this file lists. Pure.
 */
import type { CommandWords } from './command.ts';
import { REST_NEMIA_WORDS } from './commands-rest-nemia.ts';
import { REST_PAIRING_WORDS } from './commands-rest-pairing.ts';
import { REST_PROPOSAL_WORDS } from './commands-rest-proposals.ts';
import { LOGS_WORDS, MEMORY_WORDS, SERIES_WORDS } from './commands-rest-reads.ts';
import { SERVER_REST_WORDS } from './commands-rest-server.ts';
import { STATS_WORDS } from './commands-rest-stats.ts';
import { REST_ACCESS_WORDS } from './commands-rest-access.ts';
import { RETENTION_WORDS } from './commands-rest-retention.ts';
import { REST_AUDIT_WORDS } from './commands-rest-audit.ts';
import { REST_TOKEN_WORDS } from './commands-rest-tokens.ts';

/** The group's words, in the order the help lists them. */
export const REST_WORDS = [
  LOGS_WORDS,
  STATS_WORDS,
  SERIES_WORDS,
  ...SERVER_REST_WORDS,
  ...REST_NEMIA_WORDS,
  MEMORY_WORDS,
  ...REST_PAIRING_WORDS,
  ...REST_PROPOSAL_WORDS,
  ...REST_TOKEN_WORDS,
  ...REST_AUDIT_WORDS,
  ...REST_ACCESS_WORDS,
  RETENTION_WORDS,
] as const satisfies readonly CommandWords[];
