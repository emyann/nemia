/**
 * The board's colours on the docs. The board's theme is generated from `packages/ui/DESIGN.md` into `packages/ui/theme/theme.css`; this reads
 * it as text at build, so the docs take the board's palette as it is and hold no copy of it. The board follows the system's scheme; the
 * docs let a reader choose, so each scheme goes under Starlight's theme.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The board's generated theme, from the repository's root. */
const THEME = 'packages/ui/theme/theme.css';

/** The stylesheet beside the theme that writes the colours that carry a meaning, from the repository's root. */
const MEANINGS = 'packages/ui/styles/meanings.css';

/** The roles the site's stylesheets read (`src/styles/board.css`, `src/landing/landing.css`), by their name in the board's theme. */
export const ROLES = [
  '--md-sys-color-background',
  '--md-sys-color-on-secondary-container',
  '--md-sys-color-on-surface',
  '--md-sys-color-on-surface-variant',
  '--md-sys-color-outline',
  '--md-sys-color-outline-variant',
  '--md-sys-color-secondary',
  '--md-sys-color-secondary-container',
  '--md-sys-color-surface-container-high',
  '--md-sys-color-surface-container-highest',
  '--md-sys-color-surface-container-low',
  '--md-sys-color-surface-container-lowest',
] as const;

/** The colours with a meaning the home page reads (`src/landing/landing.css`), by their name in the stylesheet beside the theme. */
export const HUES = [
  '--diff-added-mark',
  '--diff-removed-mark',
  '--meaning-alive',
  '--meaning-alive-container',
  '--meaning-on-alive-container',
  '--meaning-on-yours',
  '--meaning-sage',
  '--meaning-yours',
] as const;

/** The block of a stylesheet's system-dark scheme, whose rule opens on this line. */
const DARK = '@media (prefers-color-scheme: dark) {\n  :root {';

/** What `css` gives `role` in each scheme, the light before its dark block and the dark in it; undefined where it gives none. */
const valuesOf = (css: string, role: string) => {
  const at = css.indexOf(DARK);
  const given = (text: string) => new RegExp(`^\\s*${role}:\\s*([^;]+);`, 'm').exec(text)?.[1];
  return at < 0 ? undefined : { light: given(css.slice(0, at)), dark: given(css.slice(at)) };
};

/**
 * The stylesheet that gives the docs the board's colours, dark by default and light under Starlight's light theme. Throws, naming the
 * role, where the board gives one no longer.
 * @param root The repository's root, where the board's theme is.
 */
export const boardColours = (root: string) => {
  const given = [
    { file: THEME, roles: ROLES },
    { file: MEANINGS, roles: HUES },
  ].flatMap(({ file, roles }) => {
    const css = fs.readFileSync(path.join(root, file), 'utf8');
    return roles.map((role) => {
      const values = valuesOf(css, role);
      if (!values?.light || !values.dark)
        throw new Error(
          `${file} gives no ${role} in both schemes: name the one that takes its place in apps/docs/src/theme.ts and the stylesheet that reads it`,
          { cause: { role } },
        );
      return { role, ...values };
    });
  });
  const block = (scheme: 'light' | 'dark') => given.map((each) => `${each.role}:${each[scheme]}`).join(';');
  return `:root{${block('dark')}}:root[data-theme='light']{${block('light')}}`;
};
