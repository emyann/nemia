/**
 * What the form that creates a factory asks of a template's settings, off `Template.spec.settings` as the api serves it: where each
 * setting is drawn (`settingFieldOf`, src/lib/templateSettings.ts) — open among those the template asks, folded under More
 * settings, or not at all where the factory's first writable volume sets it (`whenOrigin`) — and the `--set` word each field sends
 * (`setWordOf`): none for a field left blank or at its default, so the template's default fills it as at the command line, and
 * `<name>=<value>` for one the person filled. And the value a `--set` word gives a setting's field (`wordGivenOf`), so what a way out of
 * a refusal sets is what the field then shows.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SettingType } from 'objects';

/**
 * A declared setting as the form reads it: its name, its type, whether the template marks it to ask (`ask: true`), whether a volume
 * sets it (`whenOrigin` given), and its default as the field writes it (`String(default)`), null where it declares none.
 */
export type TemplateSettingRead = {
  readonly name: string;
  readonly type: SettingType;
  readonly ask: boolean;
  readonly follows: boolean;
  readonly defaultWord: string | null;
};

/** Where a setting is drawn: open among the asked ones, folded under More settings, or not drawn. */
export type SettingField = 'asked' | 'more' | 'none';

const settingFieldOfSpec = spec<(setting: TemplateSettingRead) => SettingField>({
  ensures: {
    aVolumeSetsIt: {
      description: 'A setting the first writable volume sets is never drawn: it asks nothing of the person',
      condition: ({ input: [p], output }) => !p.follows || output === 'none',
    },
    askedIsOpen: {
      description: 'A setting the template marks to ask is drawn open, where no volume sets it',
      condition: ({ input: [p], output }) => !(!p.follows && p.ask) || output === 'asked',
    },
    noDefaultIsOpen: {
      description: 'A setting with no default must be given, so it is drawn open, where no volume sets it',
      condition: ({ input: [p], output }) => !(!p.follows && p.defaultWord === null) || output === 'asked',
    },
    theRestIsFolded: {
      description: 'A setting not marked to ask, with a default and set by no volume, is folded under More settings',
      condition: ({ input: [p], output }) => !(!p.follows && !p.ask && p.defaultWord !== null) || output === 'more',
    },
  },
});

/** `settingFieldOf`'s type, which src/lib/templateSettings.ts takes. */
export type SettingFieldOf = Implementation<typeof settingFieldOfSpec>;

const setWordOfSpec = spec<(setting: TemplateSettingRead, given: string) => string | null>({
  ensures: {
    aVolumeSetsItSendsNothing: {
      description: 'A setting the first writable volume sets is never sent from the form',
      condition: ({ input: [p], output }) => !p.follows || output === null,
    },
    blankIsSkipped: {
      description: 'A field left blank sends no --set, so the template default fills it',
      condition: ({ input: [, given], output }) => given !== '' || output === null,
    },
    theDefaultIsSkipped: {
      description: 'A field left at its default sends no --set, so the template default fills it',
      condition: ({ input: [p, given], output }) => given !== p.defaultWord || output === null,
    },
    filledIsSent: {
      description: 'A field the person filled, other than its default, sends exactly <name>=<value>',
      condition: ({ input: [p, given], output }) =>
        !(!p.follows && given !== '' && given !== p.defaultWord) || output === p.name + '=' + given,
    },
  },
});

/** `setWordOf`'s type, which src/lib/templateSettings.ts takes: `given` is the field's value as text, a switch's `true` or `false`. */
export type SetWordOf = Implementation<typeof setWordOfSpec>;

const wordGivenOfSpec = spec<(name: string, set: string) => string | null>({
  ensures: {
    anothersGivesNothing: {
      description: 'A --set word of another setting, or that gives no value, gives this one nothing',
      condition: ({ input: [name, set], output }) => set.startsWith(name + '=') || output === null,
    },
    itsOwnGivesItsValue: {
      description: 'A --set word of the setting gives all that follows its first =, an empty value and one that holds = included',
      condition: ({ input: [name, set], output }) => !set.startsWith(name + '=') || (output !== null && name + '=' + output === set),
    },
  },
});

/** `wordGivenOf`'s type, which src/lib/templateSettings.ts takes: the setting's name, and a `--set` word. */
export type WordGivenOf = Implementation<typeof wordGivenOfSpec>;
