/**
 * The site's base path on a page's links. A page links to another by its path from the site's root (`/install/`), wherever the site is
 * served; Astro leaves such a link as written, so under a base path (`/nemia`, GitHub Pages' for a repository) it would leave the site.
 * This puts the base before each, so a page never spells it and a move to a domain of its own changes the configuration alone.
 */
import type { Nodes, Root } from 'mdast';

/** `url` under `base`, where it is a path from the site's root; any other (a full address, `//host`, an anchor) as it is. */
const under = (base: string, url: string) => (/^\/(?!\/)/.test(url) ? `${base}${url}` : url);

/** Puts `base` before every link, image and link definition of `node` and below it that is a path from the site's root. */
const rebase = (node: Nodes, base: string) => {
  if (node.type === 'link' || node.type === 'image' || node.type === 'definition') node.url = under(base, node.url);
  if ('children' in node) for (const child of node.children) rebase(child, base);
};

/**
 * Puts the site's base path before each link of a page to another page.
 * @param options The base path, with no slash at its end; empty where the site is served at its host's root.
 */
export const remarkBase = (options: { base: string }) => (tree: Root) => rebase(tree, options.base);
