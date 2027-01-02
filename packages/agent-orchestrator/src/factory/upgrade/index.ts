/**
 * The face of a templated factory's upgrade: its tree merged three ways, or, for a switch onto a template of another name, with no
 * common base (`switchTrees`); the person's choices composed into it, and the plan said; and how each conflict is resolved, by a
 * proposal of the object that holds its file, or by the person's choice (`resolutionOf`, `takenFromTree`).
 */
export {
  baseTemplateOf,
  bothText,
  compareVersions,
  compose,
  conflictCut,
  mergeBaseOf,
  mergeTrees,
  planLines,
  approveLine,
  resolveLine,
  switchTrees,
  type Choice,
  type Conflict,
  type TreeFile,
  type PlanNext,
  type Switched,
  type TreeMerge,
} from './merge.ts';
export { choicesApply, sameVersionChange } from './same-version.ts';
export { crossesMajor, upgradeHolds, upgradePicks } from './picked.ts';
export { instructionResettled, instructionTaken } from './instruction-asked.ts';
export { vouchAskedOf } from './person-files.ts';
export { keysOf } from './relied.ts';
export { addOnHeld, addOnPlace, heldBefore, renamesDue, sidesRenamed, takesOver, unheldPrograms, type AddOnRenamed } from './renamed.ts';
export {
  conflictOwners,
  keptChoiceLine,
  ownerKey,
  ownerOfKey,
  resolutionOf,
  resolvedAgain,
  segmentsOf,
  takenFromTree,
  type ResolvedAgain,
} from './resolution.ts';
export type { MergeAt, SameVersionKind } from '../../../contracts/same-version.contract.ts';
export type { ResolutionOwner, UpgradeResolution } from '../../../contracts/resolution.contract.ts';
