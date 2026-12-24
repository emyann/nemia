/**
 * What the board decides while a person edits a factory's setting: what a draft asks of the factory (`settingDraft`) and whether the
 * setting still stands as they were shown it (`settingStands`), both proved by contracts/setting-edit.contract.ts. Whether a value fits
 * its setting is the api's to say.
 */
import type {
  EditedValue,
  SettingAsk,
  SettingDraft,
  SettingHeld,
  SettingStanding,
  SettingStands,
} from '../../contracts/setting-edit.contract.ts';

export type { EditedValue, SettingAsk, SettingHeld, SettingStanding };

/**
 * What a draft asks: a draft put to the default takes the factory's own value off, so the setting follows its default again.
 * @param read The setting as read: the factory's own value and its default.
 * @param draft The value in the field; null for an empty one.
 */
export const settingDraft: SettingDraft = (read, draft) => {
  const current = read.held !== null ? read.held : read.fallback;
  if (draft === current) return { kind: 'unchanged' };
  if (draft === null) return { kind: 'blank' };
  if (draft === read.fallback) return { kind: 'cleared' };
  return { kind: 'set', value: draft };
};

/**
 * Where a save finds the setting, from the factory's own value at three times, each null for none.
 * @param seen The value the person was shown.
 * @param now The value the factory holds as the save is made.
 * @param asked The value the save asks for.
 */
export const settingStands: SettingStands = (seen, now, asked) => {
  if (now === asked) return 'done';
  return now === seen ? 'write' : 'changed';
};
