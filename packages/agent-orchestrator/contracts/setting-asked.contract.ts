/**
 * What a write of a whole factory asks of one setting (`settingAsked`, src/setting/setting.ts), read from the value the factory holds and
 * the one the write gives: nothing where they are the same, so a value that no longer fits is never judged by a write that leaves it as
 * it is; else the value to set, or `null` to take the held one off where the write leaves it out, as a proposal asks it
 * (contracts/setting-change.contract.ts judges either). Pure: the caller reads both values by the setting's name.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SettingValue } from './setting-value.contract.ts';

/** What a whole write asks of a setting: nothing, or the value to set, `null` to take the held one off. */
export type SettingAsked = { readonly kind: 'kept' } | { readonly kind: 'asked'; readonly value: SettingValue | null };

/** Whether `value` equals itself: every value JSON writes does, and no law of equality could keep a NaN. */
const comparable = (value: SettingValue | null | undefined) => value === null || value === undefined || value === value;

const settingAskedSpec = spec<(held: SettingValue | undefined, written: SettingValue | undefined) => SettingAsked>({
  requires: ({ input: [held, written] }) => comparable(held) && comparable(written),
  ensures: {
    sameIsKept: {
      description: 'Nothing is asked of a setting exactly where the write gives the value the factory holds, or neither has one',
      condition: ({ input: [held, written], output }) => (held === written) === (output.kind === 'kept'),
    },
    givenIsAsked: {
      description: 'A value the write adds or changes is asked as it is given',
      condition: ({ input: [held, written], output }) =>
        held === written || written === undefined || (output.kind === 'asked' && output.value === written),
    },
    leftOutIsTakenOff: {
      description: 'A held value the write leaves out is asked to be taken off',
      condition: ({ input: [held, written], output }) =>
        held === undefined || written !== undefined || (output.kind === 'asked' && output.value === null),
    },
  },
});

/** `settingAsked`'s type, which src/setting/setting.ts takes. */
export type SettingAskedOf = Implementation<typeof settingAskedSpec>;
