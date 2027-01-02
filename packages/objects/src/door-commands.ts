/** The command words and parser, and the MCP port's tool words and guidance. */
export { execSecretOf } from './commands-runs-exec.ts';
export { PORT_PAGE, routeToolOf, toolDescriptionOf, toolLinesOf, toolWordsOf, toolsOf } from './tool-words.ts';
export type { DescribedApi, GeneralVerb, GeneralWords, LinkWords, ToolWords } from './tool-words.ts';
export { GUIDANCE, type Guidance, portInstructions, shellGuidance } from './guidance.ts';
export {
  CLI,
  CommandRefused,
  amountOf,
  commandLine,
  dollarsOf,
  helpOf,
  parseArgv,
  type Args,
  type CommandClass,
  type CommandLink,
  type CommandWords,
  type Flag,
  type Positional,
  type Spec,
  type VerbPort,
  type WordPort,
} from './command.ts';
export { offPortWhy, type PairVerdict, portBreaks, type PortBreak, throughOf, wordKeysOf } from './port-words.ts';
export {
  COMMAND_WORDS,
  MOVED_COMMANDS,
  type DefinitionCommand,
  type DaemonCommand,
  type FactoryCommand,
  type InboxCommand,
  type MovedCommand,
  type ProgramCommand,
  type ReadCommand,
  type RepoCommand,
  type RestCommand,
  type RunCommand,
} from './commands.ts';
export { writerSpec } from './commands-writers.ts';
export { RENAMED, RENAMED_FLAGS, RETIRED_COMMANDS, renamedIn, retiredIn, type Renamed } from './commands-renamed.ts';
export {
  DRY_RUN_ALL,
  SELECTOR_FLAG_FORM,
  leftOut,
  saidFlags,
  saidOf,
  saidRefusal,
  selectorFlag,
  takesFor,
  takesOf,
  type Said,
} from './commands-flags.ts';
export { HOLDS_DAEMON, MACHINE_VERBS, type MachineVerb, READS_DISK, STREAM_COMMANDS, type StreamCommand } from './commands-machine.ts';
export {
  APPROVE_WORDS,
  ASSIGN_WORDS,
  BARE_WORDS,
  BY_CAP,
  CANCEL_WORDS,
  CONDITION_WORDS,
  EXEC_WORDS,
  HOLD_WORDS,
  PAUSE_TIMEOUT_WORDS,
  PAUSE_WORDS,
  PRUNE_WORDS,
  REFRESH_WORDS,
  RELEASE_WORDS,
  RESEND_WORDS,
  RESUME_WORDS,
  RETRY_WORDS,
  ROUTE_WORDS,
  RUN_WORDS,
  SAY_WORDS,
  START_WORDS,
  WAIT_WORDS,
  WHY_CAP,
  approveRefusal,
  declineTyped,
  holdRefusal,
  pauseRefusal,
  pauseTimeoutCheck,
  refreshRefusal,
  retryRefusal,
  timeoutRefusal,
  waitRefusal,
} from './commands-runs.ts';
export {
  INBOX_ADD_WORDS,
  INBOX_ATTACH_WORDS,
  INBOX_DETACH_WORDS,
  INBOX_FILES_WORDS,
  INBOX_QUEUE_WORDS,
  INBOX_RESEND_WORDS,
  INBOX_WORDS,
  filesNamed,
} from './commands-inbox.ts';
export {
  FACTORY_ADD_WORDS,
  FACTORY_COMMANDS_WORDS,
  FACTORY_PERMISSIONS_WORDS,
  FACTORY_SEARCH_WORDS,
  FACTORY_SETTINGS_WORDS,
  FACTORY_TRUST_WORDS,
  FACTORY_WORDS,
} from './commands-factories.ts';
export { FACTORY_SERVER_SIGN_IN_WORDS } from './commands-factories-parts.ts';
export { FACTORY_SECRET_SET_WORDS, FACTORY_SECRET_UNSET_WORDS } from './commands-factories-secrets.ts';
export { FACTORY_ADOPT_WORDS, FACTORY_RESOLVE_WORDS, FACTORY_UPGRADE_WORDS } from './commands-factories-templated.ts';
export { APPLY_WORDS } from './commands-apply.ts';
export { COPY_WORDS, DECIDE_WORDS, DELETE_WORDS, EXPLAIN_WORDS, LABEL_WORDS, PROPOSE_WORDS } from './commands-general.ts';
export { objectTyped, objectUnnamed } from './commands-general-flags.ts';
export { GET_WORDS } from './commands-general-get.ts';
export { CLIENT_WORDS, type ClientCommand, CONFIG_WORDS, EDIT_WORDS } from './commands-client.ts';
export { FACTORY_HOME_WORDS } from './commands-factories-home.ts';
export { FACTORY_MOVE_WORDS } from './commands-factories-move.ts';
export { decidedTyped } from './commands-decided.ts';
export { NO_TRUST, PRINTS } from './commands-flags.ts';
export {
  ACT_WORDS,
  type ActBlank,
  type ActRefused,
  type ActTable,
  actArgv,
  actAsked,
  actBlanks,
  actCall,
  actConfirmed,
  actJudged,
  actLine,
  actRequest,
  actServed,
  actWith,
  remediesServed,
} from './act.ts';
export { againLine, againPicked, againValues, fixLines, refusalRemedies, type Typed } from './again.ts';
export { toolRequestOf } from './tool-request.ts';
export { FACTORY_WORDS_WORDS } from './commands-factories-words.ts';
export { FACTORY_MANUAL } from './commands-factories-manual.ts';
export {
  DEFINITION_WORDS,
  POLICY_CONFIRM_WORDS,
  POLICY_PROPOSE_WORDS,
  POLICY_REACH_WORDS,
  POLICY_RM_WORDS,
  POLICY_WORDS,
  VIEWS_CATALOG_WORDS,
  VIEWS_PREVIEW_WORDS,
  WORKFLOWS_KEYS_WORDS,
} from './commands-definitions.ts';
export { AGENTS_CARD_WORDS, AGENTS_CUSTOM_WORDS, AGENTS_RUN_WORDS, AGENTS_SOURCES_WORDS } from './commands-definitions-agents.ts';
export { SKILLS_ADD_WORDS, SKILLS_DROP_WORDS, SKILLS_UPDATE_WORDS, SKILLS_USE_WORDS } from './commands-definitions-skills.ts';
export { CATALOGS_ADD_WORDS, CATALOGS_TRUST_WORDS, CATALOGS_UPDATE_WORDS } from './commands-definitions-catalogs.ts';
export { PLUGINS_ADD_WORDS, PLUGINS_UPDATE_WORDS } from './commands-definitions-plugins.ts';
export { LIBRARY_ADD_WORDS, LIBRARY_RM_WORDS } from './commands-library.ts';
export { DOWNLOAD_WORDS } from './commands-general-download.ts';
export { READ_WORDS, RECORD_WORDS, STEP_WORDS, WATCH_WORDS } from './commands-reads.ts';
export { CHECK_OUTPUT_WORDS } from './commands-reads.ts';
export { INBOX_SORTS } from './inbox-sorts.ts';
export { REPO_FILES_WORDS, REPO_LOG_WORDS, REPO_LINES_WORDS, REPO_SEARCH_WORDS, REPO_WORDS } from './commands-repo.ts';
export { DAEMON_LOG_WORDS, DAEMON_WORDS } from './commands-daemon.ts';
export { PROGRAM_WORDS, PROGRAMS_LOG_WORDS, PROGRAMS_RESTART_WORDS } from './commands-programs.ts';
export { REST_WORDS } from './commands-rest.ts';
export { LAST_TAKES, LOGS_WORDS, MEMORY_WORDS, RANGE_TAKES, SERIES_WORDS } from './commands-rest-reads.ts';
export { SERVER_REST_WORDS, SERVER_SCAN_WORDS, SERVER_WORDS } from './commands-rest-server.ts';
export { STATUS_WORDS } from './commands-rest-nemia.ts';
export { OPEN_WORDS, PAIRINGS_APPROVE_WORDS, PAIRINGS_LS_WORDS } from './commands-rest-pairing.ts';
export { PROPOSALS_APPROVE_WORDS, PROPOSALS_DECLINE_WORDS, REST_PROPOSAL_WORDS } from './commands-rest-proposals.ts';
export { AUDIT_WORDS, sinceOf } from './commands-rest-audit.ts';
export { AUTH_WHOAMI_WORDS, TOKEN_ADD_WORDS, TOKEN_LS_WORDS, TOKEN_RM_WORDS } from './commands-rest-tokens.ts';
export { ACCESS_WORDS, AUTH_CAN_I_WORDS, BIND_WORDS } from './commands-rest-access.ts';
export { RETENTION_WORDS } from './commands-rest-retention.ts';
export { STATS_KEYS, STATS_MANUAL, STATS_WORDS, statsRefusal } from './commands-rest-stats.ts';
