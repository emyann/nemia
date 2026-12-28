/** Where a file opens: over this page, or in a new tab. */
export type Opens = { readonly opens: 'here' | 'tab'; readonly href: string };

/**
 * The props of a link the kit draws, by where it opens.
 * @param link Where the file opens (`useViewer`).
 */
export const linked = (link: Opens) =>
  link.opens === 'here'
    ? { href: link.href, routerOptions: { resetScroll: false } }
    : { href: link.href, target: '_blank', rel: 'noreferrer' };
