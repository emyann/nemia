/** The face of a factory template's pure files: its layout and documents, its check, an
 * add-on's check and a template assembled with add-ons, and the draft export maps a repository onto. */
export { documentFile, isMap, spelled, type FactorySpec, type ReadFolder, type TemplateSetting } from './layout.ts';
export { checkTemplate, homeStrays } from './check.ts';
export { dutiesOf, dutiesRefused } from './duties.ts';
export { listensOf, listensUnheld } from './listens.ts';
export { programEnvRefused } from './program-env.ts';
export { statesOf } from './states.ts';
export { addOnSpec, BLOCK_NAME, blocksListed, checkAddOn, isAddOn } from './add-on.ts';
export { addOnRenamesIn } from './add-on-renames.ts';
export { assembled } from './assemble.ts';
export { listItemsOf, withSharedLines } from './shared-lines.ts';
export { causesIn, draftOf, fileField, type Draft, type Source } from './draft.ts';
export { declaredSettings } from './declared.ts';
export { startingAddOnsIn, startingHolds, type StartingAddOn, type StartingOrigin } from './starting.ts';
export { upgradeDeclaredIn } from './upgrade-add-ons.ts';
export { removedOutputLines } from './removed-outputs.ts';
