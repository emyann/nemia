/**
 * The value a setting expression reads when a workflow is loaded (`settingValue`, src/setting/setting.ts, which the folder load and the
 * template's render call for each expression they find): the factory's value where it holds one of the type the setting is declared
 * with, else the declaration's default. Refused: a name nothing declares, so a file reads only what its workflow's page (or, for a
 * template's own files, its manifest) declares; and a factory's value of another type than the declaration's, never read as the default
 * in its place, so a value set wrong is said rather than ignored. A declaration with no default and no value is refused as unset. Pure:
 * the caller reads the declarations off the page and the values off the factory, and throws the refusal with its words, naming the
 * factory's setting to fix (`nemia edit factories/<factory>`) or the page's key to declare.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A setting's value: a string, a number or a boolean, as its declaration types it. */
export type SettingValue = string | number | boolean;

/** The words a setting's declaration types it by. */
export type SettingType = 'string' | 'number' | 'boolean';

/** One value a setting lists, as JSON Schema writes an annotated choice: the value itself. What it means is for a person alone. */
export type SettingChoice = { readonly const: string };

/**
 * A setting as a page or a manifest declares it: its type, its default, where it has one, and, for a string that takes only some
 * values, those values (`oneOf`); absent where it takes any.
 */
export type SettingDeclared = {
  readonly type: SettingType;
  readonly default?: SettingValue;
  readonly oneOf?: readonly SettingChoice[];
};

/**
 * Why an expression's setting gives no value: nothing declares it, the factory's value is of another type, it is none of the values the
 * declaration lists, or it has neither value nor default.
 */
export type SettingRefusal = 'undeclared' | 'mistyped' | 'unlisted' | 'unset';

/** The value a setting gives, or why it gives none. */
export type SettingRead =
  | { readonly kind: 'value'; readonly value: SettingValue }
  | { readonly kind: 'refused'; readonly reason: SettingRefusal };

/** Whether `value` is of the type `type` names. */
const ofType = (value: SettingValue, type: SettingType) => typeof value === type;

/** Whether `declared` takes `value`: any where it lists none, else one it lists. */
const listed = (declared: SettingDeclared, value: SettingValue) =>
  declared.oneOf === undefined || declared.oneOf.some((choice) => choice.const === value);

/** Whether `out` gives `value`. */
const gives = (out: SettingRead, value: SettingValue) => out.kind === 'value' && out.value === value;

/** Whether `out` is a refusal for `reason`. */
const refuses = (out: SettingRead, reason: SettingRefusal) => out.kind === 'refused' && out.reason === reason;

/** Whether `value` is a value a setting holds that equals itself: a number that is not NaN, which no law of equality could keep. */
const comparable = (value: SettingValue | undefined) => value === undefined || value === value;

const settingValueSpec = spec<(declared: SettingDeclared | undefined, held: SettingValue | undefined) => SettingRead>({
  requires: ({ input: [declared, held] }) => comparable(held) && (declared === undefined || comparable(declared.default)),
  ensures: {
    undeclaredRefused: {
      description: 'A setting nothing declares is refused as undeclared, whatever value the factory holds under its name',
      condition: ({ input: [declared], output }) => (declared === undefined) === refuses(output, 'undeclared'),
    },
    factoryWins: {
      description: "The factory's value, of the declared type and listed where the declaration lists any, is read, whatever the default",
      condition: ({ input: [declared, held], output }) =>
        declared === undefined ||
        held === undefined ||
        !ofType(held, declared.type) ||
        !listed(declared, held) ||
        gives(output, held),
    },
    mistypedRefused: {
      description: "A factory's value of another type than the declaration's is refused as mistyped, never replaced by the default",
      condition: ({ input: [declared, held], output }) =>
        declared === undefined || held === undefined || ofType(held, declared.type) || refuses(output, 'mistyped'),
    },
    unlistedRefused: {
      description: "A factory's value that the declaration does not list is refused as unlisted, never replaced by the default",
      condition: ({ input: [declared, held], output }) =>
        declared === undefined ||
        held === undefined ||
        !ofType(held, declared.type) ||
        listed(declared, held) ||
        refuses(output, 'unlisted'),
    },
    defaultOtherwise: {
      description: 'Where the factory holds no value, the declared default is the value read',
      condition: ({ input: [declared, held], output }) =>
        declared === undefined || held !== undefined || declared.default === undefined || gives(output, declared.default),
    },
    unsetRefused: {
      description: 'Where the factory holds no value and the declaration has no default, it is refused as unset',
      condition: ({ input: [declared, held], output }) =>
        declared === undefined || held !== undefined || declared.default !== undefined || refuses(output, 'unset'),
    },
  },
});

/** `settingValue`'s type, which src/setting/setting.ts takes. */
export type SettingValueOf = Implementation<typeof settingValueSpec>;
