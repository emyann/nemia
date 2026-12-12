/**
 * The two decisions of a factory's settings page, and what its address keeps: the tabs it offers and the one open (`settingsTabs`,
 * proved by `contracts/settings-tabs.contract.ts`), and what waits on the person above them (`waitsOf`, proved by
 * `contracts/settings-waits.contract.ts`). Pure: the drawing is components/factory/FactorySettings.tsx.
 */
import type { SettingsTab, SettingsTabs } from '../../contracts/settings-tabs.contract.ts';
import type { SettingsWait, WaitsOf } from '../../contracts/settings-waits.contract.ts';

export type { SettingsTab } from '../../contracts/settings-tabs.contract.ts';
export type { SettingsWait } from '../../contracts/settings-waits.contract.ts';

/** The tab of each word the address may keep, General left out since an address with none opens it. */
const KEPT = ['template', 'automation', 'rules'] as const;

/**
 * The tabs offered, in the strip's order, and the one open.
 * @public tsverify proves it through this export.
 * @param input What decides them: whether the factory is the default one, whether it is made from a template, and the tab asked.
 */
export const settingsTabs: SettingsTabs = ({ isDefault, templated, asked }) => {
  const offered: SettingsTab[] = isDefault
    ? ['general']
    : templated
      ? ['general', 'template', 'automation', 'rules']
      : ['general', 'automation', 'rules'];
  return { offered, open: asked !== undefined && offered.includes(asked) ? asked : 'general' };
};

/**
 * What waits on the person, in the banner's order, what stops the most first.
 * @public tsverify proves it through this export.
 * @param input What the banner reads: whether the factory's file and its rules do not read, and how many conflicts wait, programs are Down
 * and places are not trusted.
 */
export const waitsOf: WaitsOf = ({ error, rulesRefused, conflicts, down, untrusted }) => {
  const waits: SettingsWait[] = [];
  if (error) waits.push('error');
  if (rulesRefused) waits.push('rules');
  if (conflicts > 0) waits.push('conflicts');
  if (down > 0) waits.push('down');
  if (untrusted > 0) waits.push('untrusted');
  return waits;
};

/**
 * The page's search: `tab`, where it is not General, and `open`, while NEMIA.md is read in place of the cards.
 * @param search The page's search, as the router parsed it.
 */
export const settingsSearch = (search: Record<string, unknown>) =>
  ({
    ...(KEPT.find((tab) => tab === search.tab) === undefined ? {} : { tab: search.tab as (typeof KEPT)[number] }),
    ...(search.open === 'instruction' ? { open: 'instruction' as const } : {}),
  }) satisfies { tab?: (typeof KEPT)[number]; open?: 'instruction' };
