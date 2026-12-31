/**
 * `agent-runtime/vocabulary`: the runtime's vocabulary, the words each harness takes, per key of a task's config (`HARNESS_CHOICES`), what
 * each harness declares it can do (`HARNESS_DECLARATIONS`, `REMOTE_DECLARATION`) and the checks that read a declaration (`misplacedOf`,
 * `takersOf`, `verbHarnessOf`, `ownArgsOf`), the harness a task naming none runs on (`DEFAULT_HARNESS`), Claude Code's permission matching
 * and measured tool sets (`CLAUDE_RULES`, its declaration's `rules`), each harness's knobs as one record (`HARNESS_KNOBS`), what its fence
 * words reach (`fenceReach`), whether a permission rule is one a task is filed with (`fileableRule`), the first character of a path its
 * rules cannot carry (`unruledIn`), the label of the choice that allows a held call from now on (`PERMISSION_ALWAYS`), and the folders it
 * reads as its own configuration inside a mounted folder (`configFolderIn`) and what it reads of a folder added beside a session's own
 * (`addedFolderReadsOf`), a memory limit read off its quantity (`memoryBytesOf`, `memoryQuantityRefusal`), and the most of a command's
 * termination message kept (`TERMINATION_MESSAGE_BYTES`), and what a process started for a task inherits of the engine's environment
 * (`inheritedEnv`), with no Effect and no I/O,
 * so a caller that only judges words imports it from anywhere. It loads the harnesses' vocabulary files, `harness/declaration.ts`,
 * `harness/claude/rules.ts`, `harness/claude/permission-words.ts`, `harness/choices.ts`, `harness/reach.ts`, `harness/config-folders.ts`,
 * `harness/inherited-env.ts`, `core/memory.ts` and `core/own.ts` alone (`test/vocabulary-door.test.ts`).
 */
export {
  CLAUDE_CONTEXT_TOKENS,
  CLAUDE_EFFORTS,
  CLAUDE_MARKETPLACE_FILE as PLUGIN_MARKETPLACE_FILE,
  CLAUDE_PERMISSION_MODES,
  CLAUDE_PIN,
  CLAUDE_SDK_VERSION,
} from './harness/claude/vocabulary.ts';
export { PERMISSION_ALWAYS } from './harness/claude/permission-words.ts';
export { CLAUDE_RULES, type ClaudeRules, type Dated } from './harness/claude/rules.ts';
export { CODEX_EFFORTS, CODEX_PIN, CODEX_SANDBOXES, CODEX_SIGN_IN_COMMAND } from './harness/codex/vocabulary.ts';
export {
  CAPABILITIES,
  DEFAULT_HARNESS,
  DEFAULT_SIGN_IN,
  HARNESS_DECLARATIONS,
  declares,
  misplacedOf,
  ownArgsOf,
  takersOf,
  verbHarnessOf,
  type Capability,
  type FenceWordMeaning,
  type HarnessDeclaration,
  type HarnessDeclared,
  type HarnessNeeds,
  type HarnessSignInFix,
  type OwnArgs,
  type VerbHarness,
} from './harness/declaration.ts';
export { passRefusal } from './harness/pass.ts';
export { TERMINATION_MESSAGE_BYTES } from './harness/command/vocabulary.ts';
export { REMOTE_DECLARATION } from './a2a/vocabulary.ts';
export { HARNESS_CHOICES, HARNESS_KNOBS, type HarnessKnobs } from './harness/choices.ts';
export { fenceReach, fileableRule, unruledIn, type FenceReach } from './harness/reach.ts';
export { ADDED_FOLDER_READS, addedFolderReadsOf, CONFIG_FOLDERS, configFolderIn, type AddedFolderReads } from './harness/config-folders.ts';
export type { ListedModel } from '../contracts/listed-models.contract.ts';
export type { RecordLeft, RecordPlace } from '../contracts/record-fate.contract.ts';
export type { TranscriptGone } from '../contracts/transcript-gone.contract.ts';
export type { Admission, AdmissionAnswer, AdmissionCall } from './harness/admission.ts';
export { memoryBytesOf, memoryQuantityRefusal } from './core/memory.ts';
export { inheritedEnv, type Inheriting } from './harness/inherited-env.ts';
export { withoutTelemetry } from './harness/telemetry.ts';
