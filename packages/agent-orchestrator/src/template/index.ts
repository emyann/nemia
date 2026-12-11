/** The face of a factory template's pure files: its layout and documents, its check, and the draft export maps a repository onto. */
export { documentFile, isMap, spelled, type FactorySpec, type ReadFolder, type TemplateSetting } from './layout.ts';
export { checkTemplate } from './check.ts';
export { listItemsOf, withSharedLines } from './shared-lines.ts';
export { draftOf, type Draft, type Source } from './draft.ts';
export { declaredSettings } from './declared.ts';
