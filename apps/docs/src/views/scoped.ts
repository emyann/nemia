/**
 * The drawings' sheet (`views.css`) kept to the drawings, as a PostCSS plugin over what Tailwind wrote. Each rule goes under
 * `:where([data-parts])`, which adds no weight, so the rules stand to one another as they did; a rule of the page's root or its body is
 * the drawing's own box. The package's dark scheme follows the system; here it follows the docs' theme select, dark unless the reader
 * chose light, as `src/theme.ts` does for the site's own colours. Keyframes, faces and registered properties are left as they are.
 */
import type { AtRule, ChildNode, Container, Plugin, Rule } from 'postcss';

/** The file the plugin acts on; every other sheet of the site is passed through. */
const SHEET = '/src/views/views.css';

/** What stands for a drawing, in the place of the page's root. */
const BOX = '[data-parts]';

/** The docs' dark theme: the root, unless its reader chose light. */
const DARK = ":where(:root:not([data-theme='light']))";

/** The page's root or its body at a selector's start, by any of the names a sheet gives it. */
const PAGE = /^(?::root|:host|html|body)(?![\w-])/;

const scopedSelector = (selector: string) => (PAGE.test(selector) ? selector.replace(PAGE, BOX) : `:where(${BOX}) ${selector}`);

/** Whether `node` stands inside a rule, or among keyframes, whose selectors name no element of the page. */
const isInside = (node: Rule | AtRule) => {
  for (let at: Container | undefined = node.parent; at !== undefined; at = at.parent as Container | undefined)
    if (at.type === 'rule' || (at.type === 'atrule' && (at as unknown as AtRule).name.endsWith('keyframes'))) return true;
  return false;
};

/** Puts the rules `dark` holds in its place, under the docs' dark theme: by their selectors, or nested where it stands inside a rule. */
const darkened = (dark: AtRule, rule: (selector: string) => Rule) => {
  if (dark.params.replace(/\s/g, '') !== '(prefers-color-scheme:dark)')
    throw dark.error(`the docs choose their own scheme, and ${dark.params} cannot be read as theirs: teach apps/docs/src/views/scoped.ts`);
  if (isInside(dark)) {
    const nested = rule(`${DARK} &`);
    nested.append(dark.nodes);
    dark.replaceWith(nested);
    return;
  }
  dark.walkRules((each) => {
    if (!isInside(each)) each.selectors = each.selectors.map((selector) => `${DARK} ${selector}`);
  });
  dark.replaceWith(dark.nodes);
};

/** The plugin, given to Vite's PostCSS (`astro.config.mjs`). */
export const scopedViews = () =>
  ({
    postcssPlugin: 'docs-scoped-views',
    Once: (root, { Rule: Made }) => {
      const file = root.source?.input.file?.split('?')[0];
      if (!file?.endsWith(SHEET)) return;
      root.walkRules((rule) => {
        if (!isInside(rule)) rule.selectors = rule.selectors.map(scopedSelector);
      });
      root.walkAtRules('media', (at) => {
        if (at.params.includes('prefers-color-scheme')) darkened(at, (selector) => new Made({ selector }));
      });
    },
  }) satisfies Plugin;
