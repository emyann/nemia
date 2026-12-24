/**
 * What a proposal's change of one of a factory's settings does (`settingChange`, src/setting/setting.ts), judged where it is proposed and
 * again where it is applied: the value it sets, the held value it takes off so the declared default is read again (`null` asked), or why
 * it is refused. Refused: a setting nothing in the factory declares; a value of another type than the declaration's, never converted; and
 * a value taken off a setting with no default, which every run would then refuse as unset. Pure: the caller gathers the declarations,
 * and words the refusal.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SettingDeclared, SettingRefusal, SettingValue } from './setting-value.contract.ts';

/** What a change of a setting does: the value set, the held value taken off, or why neither. */
export type SettingChanged =
  | { readonly kind: 'set'; readonly value: SettingValue }
  | { readonly kind: 'cleared' }
  | { readonly kind: 'refused'; readonly reason: SettingRefusal };

/** Whether `value` equals itself: every value JSON writes does, and no law of equality could keep a NaN. */
const comparable = (value: SettingValue | null | undefined) => value === null || value === undefined || value === value;

/** Whether `out` is a refusal for `reason`. */
const refuses = (out: SettingChanged, reason: SettingRefusal) => out.kind === 'refused' && out.reason === reason;

const settingChangeSpec = spec<(declared: SettingDeclared | undefined, asked: SettingValue | null) => SettingChanged>({
  requires: ({ input: [declared, asked] }) => comparable(asked) && (declared === undefined || comparable(declared.default)),
  ensures: {
    undeclaredRefused: {
      description: 'A setting is refused as undeclared exactly where nothing in the factory declares it, whatever is asked of it',
      condition: ({ input: [declared], output }) => (declared === undefined) === refuses(output, 'undeclared'),
    },
    typedIsSet: {
      description: 'A value of the declared type is set as it was asked',
      condition: ({ input: [declared, asked], output }) =>
        declared === undefined || asked === null || typeof asked !== declared.type || (output.kind === 'set' && output.value === asked),
    },
    mistypedRefused: {
      description: 'A value of another type than the declared one is refused as mistyped, never converted or replaced by the default',
      condition: ({ input: [declared, asked], output }) =>
        declared === undefined || asked === null || typeof asked === declared.type || refuses(output, 'mistyped'),
    },
    defaultReadAgain: {
      description: 'A held value is taken off where the setting declares a default for its readers to take',
      condition: ({ input: [declared, asked], output }) =>
        declared === undefined || asked !== null || declared.default === undefined || output.kind === 'cleared',
    },
    neededStays: {
      description: 'A held value is not taken off a setting with no default, which would leave it with no value: refused as unset',
      condition: ({ input: [declared, asked], output }) =>
        declared === undefined || asked !== null || declared.default !== undefined || refuses(output, 'unset'),
    },
  },
});

/** `settingChange`'s type, which src/setting/setting.ts takes. */
export type SettingChange = Implementation<typeof settingChangeSpec>;
