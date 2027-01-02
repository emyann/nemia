/**
 * The face of a factory made from a template's pure files: its settings resolved and given, the template rendered into its tree, and
 * why it does not render.
 */
export { overlaid, resolveSettings, settingCauses, settingWords, substitute, type Settings } from './settings.ts';
export { problemsSaid, type Unrendered } from './pins.ts';
export { filledParts, renderFactory } from './render.ts';
