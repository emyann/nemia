import type { PageWayOf } from '../../contracts/page-way.contract.ts';

/**
 * The way the page `to` comes as the person leaves `from`: along the strip where both are its tabs, else it rises.
 * @param tabs The addresses of the strip's tabs, in their order; none where the page stands under no strip.
 * @param from The page the person was on.
 * @param to The page the person moves to.
 */
export const pageWayOf: PageWayOf = (tabs, from, to) => {
  const was = tabs.findIndex((tab) => tab === from);
  const now = tabs.findIndex((tab) => tab === to);
  if (was === -1 || now === -1 || was === now) return 'rise';
  return now > was ? 'forward' : 'back';
};
