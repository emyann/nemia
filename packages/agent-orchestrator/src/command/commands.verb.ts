/**
 * The command table: every entry of the in-process CLI with a handler, each defined in its feature's folder and listed here once
 * (`COMMANDS`), and the whole table (`TABLE`) with those the CLI runs itself (`RAN`).
 */
import { APPROVE } from '../gate/commands.verb.ts';
import { ROUTE } from '../gate/route.verb.ts';
import { RETRY } from '../retry/commands.verb.ts';
import { REFRESH } from '../revisions/commands.verb.ts';
import { SAY } from '../say/commands.verb.ts';
import { CONDITION } from '../condition/condition.verb.ts';
import { AGENT_CARD } from '../roster/commands.verb.ts';
import { CHECK_OUTPUT, LOGS } from '../object/commands.verb.ts';
import { STATS } from '../stats/commands.verb.ts';
import { SERIES } from '../series/commands.verb.ts';
import { BASE_FILE } from '../base-file/base-file.verb.ts';
import { PAGES } from '../steps/commands.verb.ts';
import { CANCEL } from '../cancel/commands.verb.ts';
import { HOLD, RELEASE } from '../wait/commands.verb.ts';
import { ASSIGN } from '../assignee/commands.verb.ts';
import { WAIT } from '../await/commands.verb.ts';
import { PRUNE } from '../forget/commands.verb.ts';
import { TICK, UP } from '../tick/commands.verb.ts';
import { AGENTS_SOURCES } from '../sources/sources.verb.ts';
import { SKILLS_INSTALL, SKILLS_UPDATE } from '../skills/install.verb.ts';
import { CATALOGS_ADD, CATALOGS_TRUST, CATALOGS_UPDATE } from '../skills/catalog.verb.ts';
import { PLUGINS_INSTALL, PLUGINS_UPDATE } from '../skills/plugin.verb.ts';
import { type Command, type Ran, type Served, tableEntry } from './entry.verb.ts';
import { AGENTS_CUSTOM } from '../custom/custom.verb.ts';
import { LIBRARY_ENTRIES } from '../agents/library.verb.ts';
import { WORKFLOW_ENTRIES } from '../workflows/workflows.verb.ts';
import { FACTORIES } from '../factory/factory.verb.ts';
import { TEMPLATES } from '../template/template.verb.ts';
import { INBOXES } from '../inbox/commands.verb.ts';
import { START } from '../start/commands.verb.ts';
import { PAUSE_ENTRIES } from '../pause/pause-timeout.verb.ts';
import { BARE } from '../wall/wall.verb.ts';
import { STATUS } from '../nemia/status.verb.ts';
import { ACCESS } from '../role/access.verb.ts';
import { MEMORY } from '../nemia/memory.verb.ts';
import { SERVICE_COMMANDS } from '../service/restart.verb.ts';
import { AUDIT_COMMANDS } from '../audit/commands.verb.ts';
import { TOKEN_COMMANDS } from '../token/commands.verb.ts';
import { PAIRING_COMMANDS, UPLOAD_LINK } from '../pairing/commands.verb.ts';
import { NEEDS_COMMANDS } from '../needs/commands.verb.ts';
import { CLAUDE_TOKEN_COMMANDS } from '../sign-in/sign-in.verb.ts';
import { RELEASES } from '../release/upgrade.verb.ts';
import { VERSIONS } from '../release/version.verb.ts';
import { DAEMON } from '../daemon/daemon.verb.ts';
import { FRONTMATTER_REWRITE } from '../frontmatter/frontmatter.verb.ts';
import { ADMIT } from '../admission/admit.verb.ts';
import { POLICY_ENTRIES } from '../auto/auto.verb.ts';
import { POLICY_REACH } from '../reach/reach.verb.ts';

/** The reads of the store, in the order `nemia`'s help lists them. */
const READS: readonly (Command | Served)[] = [tableEntry(CHECK_OUTPUT), LOGS, STATS];

/** The commands the CLI serves alone and runs itself, in the order `nemia`'s help lists them. */
const RAN: readonly Ran[] = [TICK, UP];

/** Every command with a handler defined once, in the order `nemia`'s help lists them: the in-process CLI's list of entries. */
export const COMMANDS: readonly (Command | Served)[] = [
  START,
  ...INBOXES,
  ...FACTORIES,
  ...TEMPLATES,
  tableEntry(RETRY),
  tableEntry(APPROVE),
  tableEntry(ROUTE),
  tableEntry(CONDITION),
  tableEntry(REFRESH),
  tableEntry(SAY),
  ...READS,
  ...PAGES,
  BASE_FILE,
  SERIES,
  AGENT_CARD,
  AGENTS_SOURCES,
  AGENTS_CUSTOM,
  SKILLS_INSTALL,
  SKILLS_UPDATE,
  CATALOGS_ADD,
  CATALOGS_UPDATE,
  CATALOGS_TRUST,
  PLUGINS_INSTALL,
  PLUGINS_UPDATE,
  ...LIBRARY_ENTRIES,
  tableEntry(CANCEL),
  tableEntry(HOLD),
  tableEntry(RELEASE),
  tableEntry(ASSIGN),
  WAIT,
  PRUNE,
  ...PAUSE_ENTRIES,
  tableEntry(BARE),
  STATUS,
  ACCESS,
  MEMORY,
  ...POLICY_ENTRIES,
  POLICY_REACH,
  ...SERVICE_COMMANDS,
  ...NEEDS_COMMANDS,
  ...TOKEN_COMMANDS,
  ...AUDIT_COMMANDS,
  ...PAIRING_COMMANDS,
  tableEntry(UPLOAD_LINK),
  ...CLAUDE_TOKEN_COMMANDS,
  ...RELEASES,
  ...VERSIONS,
  DAEMON,
  FRONTMATTER_REWRITE,
  ...WORKFLOW_ENTRIES,
];

/**
 * The whole table, in the order `nemia`'s help lists them: `nemia start`, then every other command with a handler, then
 * those the CLI runs itself (`RAN`).
 */
export const TABLE: readonly (Command | Served | Ran)[] = [...COMMANDS, ...RAN, ADMIT];
