/**
 * Whether one add-on a template's manifest lists as a factory's start (`spec.addOns[i]` of a FactoryTemplate's `nemia.yaml`) can be
 * attached by name, judged by itself against the add-on Nemia ships under that name (agent-orchestrator, src/template/starting.ts,
 * `startingRefusal`): `listed` the entry, its name and the settings it gives; `earlier` the names listed before it; `shipped` the
 * add-on of `add-ons/` with that name and the settings its manifest declares, or none where Nemia ships no add-on of the name. What
 * the add-ons break once assembled with the template and with each other (a step both insert, a setting both declare, a range of
 * `needs` the template's version is outside) is `assembledTree`'s, not this function's. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { TemplateParameterType } from 'objects';

/** A setting's value as a manifest writes it: a string, a number or a boolean. */
export type StartingValue = string | number | boolean;

/** One setting a starting add-on is given: the add-on's setting by its key, and its value. */
export type StartingSetting = { readonly key: string; readonly value: StartingValue };

/**
 * One entry of a template's `spec.addOns`: the shipped add-on's name, the settings the factory starts with for it, and the origin
 * condition it is attached under, where it has one, on the rule a setting's `whenOrigin` follows (`origin-params.contract.ts`): with
 * `whenOrigin: <host>` only where the factory's first writable volume was cloned from that host, with `unlessOrigin: <host>` everywhere
 * else (a folder of the machine, another host, no writable volume). Each a bare lower-case host, and never both: the template's check
 * refuses either, so no entry reaching these functions has both.
 */
export type StartingAddOn = {
  readonly name: string;
  readonly settings: readonly StartingSetting[];
  readonly whenOrigin?: string;
  readonly unlessOrigin?: string;
};

/**
 * The origin a factory is made on, as the condition reads it: the host its first writable volume was cloned from, lower-cased; absent
 * where it has no writable volume, or that volume was given by its path (`originSetsAt`'s reading of the volumes).
 */
export type StartingOrigin = { readonly originHost?: string };

/** A setting an add-on's manifest declares: its key and its type. */
export type DeclaredSetting = { readonly key: string; readonly type: TemplateParameterType };

/** An add-on Nemia ships, as its manifest reads: its name and the settings it declares. */
export type ShippedAddOn = { readonly name: string; readonly settings: readonly DeclaredSetting[] };

/** A refusal: why, and the setting it is about where it is about one. */
export type StartingRefusal =
  | { readonly reason: 'NotShipped' }
  | { readonly reason: 'ListedTwice' }
  | { readonly reason: 'SettingNotDeclared'; readonly setting: string }
  | { readonly reason: 'SettingMistyped'; readonly setting: string };

/** The type a value of `value` reads as. */
const typeOf = (value: StartingValue) =>
  typeof value === 'string' ? 'string' : typeof value === 'number' ? 'number' : ('boolean' satisfies TemplateParameterType);

/** Whether `add` declares a setting `key`. */
const declares = (add: ShippedAddOn, key: string) => add.settings.some((one) => one.key === key);

/** Whether `add` declares the setting `given` gives, of the type its value reads as. */
const takes = (add: ShippedAddOn, given: StartingSetting) =>
  add.settings.some((one) => one.key === given.key && one.type === typeOf(given.value));

/**
 * Where an entry gives several settings the add-on does not take, which it names is the code's (the first in the entry's order), and so
 * whether that one is undeclared or mistyped: `open`, the laws binding the reason to the setting it names (`reasonFitsSetting`).
 */
const startingRefusalSpec = spec<
  (listed: StartingAddOn, earlier: readonly string[], shipped: ShippedAddOn | undefined) => StartingRefusal | null
>({
  open: ['output.setting', 'output.reason'],
  requires: ({ input: [listed, , shipped] }) => shipped === undefined || shipped.name === listed.name,
  ensures: {
    notShipped: {
      description: 'A name Nemia ships no add-on of is refused as not shipped',
      condition: ({ input: [, , shipped], output }) => shipped !== undefined || output?.reason === 'NotShipped',
    },
    shippedIsNotNotShipped: {
      description: 'A name Nemia ships an add-on of is never refused as not shipped',
      condition: ({ input: [, , shipped], output }) => shipped === undefined || output?.reason !== 'NotShipped',
    },
    listedTwice: {
      description: 'A shipped add-on listed again after itself is refused as listed twice',
      condition: ({ input: [listed, earlier, shipped], output }) =>
        shipped === undefined || !earlier.includes(listed.name) || output?.reason === 'ListedTwice',
    },
    undeclaredRefused: {
      description: 'A setting the add-on does not declare refuses the entry, once it is shipped and listed once',
      condition: ({ input: [listed, earlier, shipped], output }) =>
        shipped === undefined ||
        earlier.includes(listed.name) ||
        listed.settings.every((given) => declares(shipped, given.key)) ||
        output?.reason === 'SettingNotDeclared' ||
        output?.reason === 'SettingMistyped',
    },
    namedSettingIsGiven: {
      description: 'A refusal about a setting names one the entry gives and the add-on does not take as given',
      condition: ({ input: [listed, , shipped], output }) =>
        output === null ||
        (output.reason !== 'SettingNotDeclared' && output.reason !== 'SettingMistyped') ||
        (shipped !== undefined && listed.settings.some((given) => given.key === output.setting && !takes(shipped, given))),
    },
    reasonFitsSetting: {
      description: 'A setting refused as not declared is one the add-on does not declare; one refused as mistyped is one it declares',
      condition: ({ input: [, , shipped], output }) =>
        output === null ||
        (output.reason !== 'SettingNotDeclared' && output.reason !== 'SettingMistyped') ||
        (shipped !== undefined && declares(shipped, output.setting) === (output.reason === 'SettingMistyped')),
    },
    passesExactly: {
      description:
        'An entry passes exactly when Nemia ships it, it is listed once, and it gives each setting the add-on declares of its type',
      condition: ({ input: [listed, earlier, shipped], output }) =>
        (output === null) ===
        (shipped !== undefined && !earlier.includes(listed.name) && listed.settings.every((given) => takes(shipped, given))),
    },
  },
});

/** `startingRefusal`'s type, which `src/template/starting.ts` takes. `earlier` is the names before it that hold on the same origin. */
export type StartingRefusalOf = Implementation<typeof startingRefusalSpec>;

/** Whether `listed` carries at most one origin condition, as the template's check holds every entry. */
const oneCondition = (listed: StartingAddOn) => listed.whenOrigin === undefined || listed.unlessOrigin === undefined;

const startingHoldsSpec = spec<(listed: StartingAddOn, origin: StartingOrigin) => boolean>({
  requires: ({ input: [listed] }) => oneCondition(listed),
  ensures: {
    unconditionedHolds: {
      description: 'An entry with no origin condition is attached on every origin',
      condition: ({ input: [listed], output }) => listed.whenOrigin !== undefined || listed.unlessOrigin !== undefined || output,
    },
    whenOriginExactly: {
      description: 'An entry with whenOrigin is attached exactly where the first writable volume was cloned from that host',
      condition: ({ input: [listed, origin], output }) =>
        listed.whenOrigin === undefined || output === (origin.originHost === listed.whenOrigin),
    },
    unlessOriginExactly: {
      description: 'An entry with unlessOrigin is attached exactly where the first writable volume was not cloned from that host',
      condition: ({ input: [listed, origin], output }) =>
        listed.unlessOrigin === undefined || output === (origin.originHost !== listed.unlessOrigin),
    },
  },
});

/** `startingHolds`'s type, which `src/template/starting.ts` takes: whether an entry is attached to a factory made on `origin`. */
export type StartingHolds = Implementation<typeof startingHoldsSpec>;

/** The host an entry's condition names, where it names one. */
const hostOf = (listed: StartingAddOn) => listed.whenOrigin ?? listed.unlessOrigin;

/**
 * The origins a template's starting add-ons are judged on, so that two entries are judged together only where both can be attached:
 * the origin with no host, and one for each host a condition names. Every other origin selects as the one with no host does, since no
 * condition names its host; which order the origins come in, and whether one is said twice, is the code's (`open`).
 */
const startingOriginsSpec = spec<(listed: readonly StartingAddOn[]) => readonly StartingOrigin[]>({
  open: ['output'],
  ensures: {
    hostlessJudged: {
      description: 'The origin with no host (a folder of the machine, or no writable volume) is always judged',
      condition: ({ output }) => output.some((origin) => origin.originHost === undefined),
    },
    namedHostJudged: {
      description: 'Each host an entry names in its condition is judged',
      condition: ({ input: [listed], output }) =>
        listed.every((one) => hostOf(one) === undefined || output.some((origin) => origin.originHost === hostOf(one))),
    },
    onlyNamedHosts: {
      description: 'No host is judged that no entry names',
      condition: ({ input: [listed], output }) =>
        output.every((origin) => origin.originHost === undefined || listed.some((one) => hostOf(one) === origin.originHost)),
    },
  },
});

/** `startingOrigins`'s type, which `src/template/starting.ts` takes. */
export type StartingOrigins = Implementation<typeof startingOriginsSpec>;
