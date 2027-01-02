/**
 * What a change of one of a factory's settings does (`settingChange`, src/setting/setting.ts), judged wherever one is asked: a proposal
 * as it is made and again as it is applied, and a write of the whole factory. The value it sets, the held value it takes off (`null`
 * asked), or why it is refused. Refused: a setting nothing in the factory declares, unless the change takes off a value the factory
 * holds of it, which is how a value that no longer fits goes; a value of another type than the declaration's, never converted; and a
 * value taken off a setting with no default, which every run would then refuse as unset. Pure: the caller gathers the declarations and
 * what is held, and words the refusal.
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

/** Whether `declared` takes `value`: any where it lists none, else one it lists. */
const listed = (declared: SettingDeclared, value: SettingValue) =>
  declared.oneOf === undefined || declared.oneOf.some((choice) => choice.const === value);

const settingChangeSpec = spec<(declared: SettingDeclared | undefined, asked: SettingValue | null, held: boolean) => SettingChanged>({
  requires: ({ input: [declared, asked] }) => comparable(asked) && (declared === undefined || comparable(declared.default)),
  ensures: {
    undeclaredRefused: {
      description: 'A setting is refused as undeclared exactly where nothing declares it and the change does not take off a held value',
      condition: ({ input: [declared, asked, held], output }) =>
        (declared === undefined && !(asked === null && held)) === refuses(output, 'undeclared'),
    },
    strayTakenOff: {
      description: 'A held value of a setting nothing declares is taken off where that is asked',
      condition: ({ input: [declared, asked, held], output }) =>
        declared !== undefined || asked !== null || !held || output.kind === 'cleared',
    },
    typedIsSet: {
      description: 'A value of the declared type, listed where the declaration lists any, is set as it was asked',
      condition: ({ input: [declared, asked], output }) =>
        declared === undefined ||
        asked === null ||
        typeof asked !== declared.type ||
        !listed(declared, asked) ||
        (output.kind === 'set' && output.value === asked),
    },
    unlistedRefused: {
      description: 'A value of the declared type that the declaration does not list is refused as unlisted, never replaced by the default',
      condition: ({ input: [declared, asked], output }) =>
        declared === undefined ||
        asked === null ||
        typeof asked !== declared.type ||
        listed(declared, asked) ||
        refuses(output, 'unlisted'),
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
