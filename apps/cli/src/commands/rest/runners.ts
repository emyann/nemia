/**
 * The runners of the group's commands (`objects`' `REST_WORDS`), by name: each takes its words parsed against its spec, asks the api
 * through `asked`, prints what it answers, and answers its exit code. The table is total over the group's names, so one left out does
 * not compile.
 */
import type { RestCommand } from 'objects';
import type { Runner } from '../runner.ts';
import { access } from './access.ts';
import { retention } from './retention.ts';
import { audit } from './audit.ts';
import { authCanI, authWhoami } from './auth.ts';
import { bind } from './bind.ts';
import { series } from './meters.ts';
import { status } from './nemia.ts';
import { boardOpen, pairingsApprove, pairingsLs } from './pairing.ts';
import { proposalsApprove, proposalsDecline } from './proposals.ts';
import { logs, memory } from './reads.ts';
import { server, serverScan } from './server.ts';
import { stats } from './stats.ts';
import { tokenAdd, tokenLs, tokenRm } from './tokens.ts';

/** Each of the group's commands' runner. */
export const REST_RUNNERS: Readonly<Record<RestCommand, Runner>> = {
  logs,
  stats,
  series,
  server,
  'server scan': serverScan,
  status,
  memory,
  'pairings ls': pairingsLs,
  'pairings approve': pairingsApprove,
  open: boardOpen,
  'proposals approve': proposalsApprove,
  'proposals decline': proposalsDecline,
  'token add': tokenAdd,
  'token ls': tokenLs,
  'token rm': tokenRm,
  'auth whoami': authWhoami,
  'auth can-i': authCanI,
  audit,
  access,
  retention,
  bind,
};
