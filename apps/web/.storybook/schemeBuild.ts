/**
 * What Storybook's toolchain adds to draw a story in either theme, read by `main.ts` (a person's Storybook) and `vitest.config.ts` (the
 * stories project) and never by the board's own build: the PostCSS transform that copies each `prefers-color-scheme` rule of the
 * board's styles under the root class of its theme (`postcss-dark-theme-class`, the classes of `scheme.ts`), keeping the media copy
 * for a page with no class.
 */
import themeClass from 'postcss-dark-theme-class';
import { SCHEME_CLASSES } from './scheme.ts';

/** The PostCSS plugins of Storybook's toolchain: the scheme transform under the classes of `scheme.ts`. */
export const schemePlugins = () => [themeClass({ darkSelector: `.${SCHEME_CLASSES.dark}`, lightSelector: `.${SCHEME_CLASSES.light}` })];
