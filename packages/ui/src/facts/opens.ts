import type { LinkProps } from 'react-aria-components';

/**
 * Where a file opens, as the props a link takes: its address, and, by what the surface says, a new tab or what its router is handed. A part
 * passes them on whole and builds none.
 */
export type Opens = Pick<LinkProps, 'href' | 'target' | 'rel' | 'routerOptions'>;

/**
 * An address opened in a new tab.
 * @param href The address.
 */
export const inATab = (href: string) => ({ href, target: '_blank', rel: 'noreferrer' }) satisfies Opens;
