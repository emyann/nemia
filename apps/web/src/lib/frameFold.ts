/**
 * How the frame stands around its one sidebar and its one side sheet (`frameFold`, proved by `contracts/frame-fold.contract.ts`): the
 * sidebar's form, the sheet's form and what the sheet shows (what the address's `?bar=` names, or Nemia's chat). Pure and
 * level-triggered: the fold the docked sheet makes under 1600 is read from what holds now, never written as the person's fold, so the
 * sidebar comes back as the person keeps it the moment the sheet closes.
 */
import type { FrameAt, FrameFoldOf } from '../../contracts/frame-fold.contract.ts';

/**
 * The sheet shows what the address's `?bar=` names wherever it names one, else her chat where her face opened it off her own page, else
 * nothing; it is modal on a narrow screen and docked wider. The sidebar is the drawer on a narrow screen; wider it is folded where the
 * person folded it or where the docked sheet takes its room under 1600, and docked otherwise.
 * @param at What holds now: the screen's width, whether the person keeps the sidebar open, what the address's `?bar=` names and her sheet.
 */
export const frameFold: FrameFoldOf = (at: FrameAt) => {
  const shows = at.barOpen ? 'bar' : at.sheetOpen && !at.ownsChat ? 'her' : 'none';
  const wanted = shows !== 'none';
  if (at.width === 'narrow') return { sidebar: 'drawer', sheet: wanted ? 'modal' : 'none', shows };
  const folded = !at.sidebarOpen || (at.width === 'medium' && wanted);
  return { sidebar: folded ? 'folded' : 'docked', sheet: wanted ? 'docked' : 'none', shows };
};

/** The cookie that keeps the person's fold of the sidebar, read when the frame first draws. */
const SIDEBAR_COOKIE = 'sidebar_state';

/** How long the fold is kept, in seconds: a week. */
const SIDEBAR_COOKIE_AGE = 60 * 60 * 24 * 7;

/**
 * Whether the person keeps the sidebar open, as `sidebarCookie` last kept its fold: folded only where a `sidebar_state=false` pair is
 * kept, open for none.
 * @param cookie The page's `document.cookie`.
 */
export function sidebarOpenOf(cookie: string) {
  return !cookie.split(';').some((pair) => pair.trim() === `${SIDEBAR_COOKIE}=false`);
}

/**
 * The cookie that keeps the person's fold, for a week, across the whole board: written only when they fold or unfold the sidebar, never
 * for the fold the sheet makes.
 * @param open Whether they keep the sidebar open.
 */
export function sidebarCookie(open: boolean) {
  return `${SIDEBAR_COOKIE}=${open}; path=/; max-age=${SIDEBAR_COOKIE_AGE}`;
}
