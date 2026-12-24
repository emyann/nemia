/**
 * What the board decides while a person edits a factory's setting (apps/web, src/lib/settingEdit.ts): what a draft asks of the factory
 * (`settingDraft`), and whether the setting still stands as the person was shown it when they save (`settingStands`).
 *
 * The board judges no value: whether a value fits its setting is the api's to say. What it decides is what to send. A draft equal to the
 * default asks for the factory's own value to be taken off, so the setting follows its default again when a later version moves it; a
 * field left empty holds no value to send. And a save first reads the setting again: one that somebody else moved meanwhile is shown,
 * never written over.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A setting's value, as the api serves it. */
export type EditedValue = string | number | boolean;

/** A setting as read: the factory's own value and its default, each null where there is none. */
export type SettingHeld = { readonly held: EditedValue | null; readonly fallback: EditedValue | null };

/** What a draft asks: nothing, nothing that can be sent yet, the factory's own value taken off, or a value set. */
export type SettingAsk =
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'blank' }
  | { readonly kind: 'cleared' }
  | { readonly kind: 'set'; readonly value: EditedValue };

/** Where a save finds the setting: already as asked, as the person was shown it, or changed by someone else. */
export type SettingStanding = 'done' | 'write' | 'changed';

/** The value a run would start with: the factory's own, else the default. */
const current = (read: SettingHeld) => (read.held !== null ? read.held : read.fallback);

const settingDraftSpec = spec<(read: SettingHeld, draft: EditedValue | null) => SettingAsk>({
  /** A draft is never NaN, which equals nothing, itself included, so no ask keeps the laws at it: the number field gives null for it. */
  requires: ({ input: [, draft] }) => typeof draft !== 'number' || !Number.isNaN(draft),
  ensures: {
    sameAsksNothing: {
      description: 'A draft asks nothing exactly when it is the value in use',
      condition: ({ input: [read, draft], output }) => (output.kind === 'unchanged') === (draft === current(read)),
    },
    emptyIsNotSent: {
      description: 'A field emptied of a value it had is blank, and only such a field is',
      condition: ({ input: [read, draft], output }) => (output.kind === 'blank') === (draft === null && current(read) !== null),
    },
    defaultClears: {
      description: "A draft put to the default takes the factory's own value off, and no other draft does",
      condition: ({ input: [read, draft], output }) =>
        (output.kind === 'cleared') === (draft !== null && draft !== current(read) && draft === read.fallback),
    },
    otherwiseSetAsTyped: {
      description: 'A value set is the one drafted, neither the value in use nor the default',
      condition: ({ input: [read, draft], output }) =>
        output.kind === 'set' ? output.value === draft && draft !== current(read) && draft !== read.fallback : true,
    },
  },
});
export type SettingDraft = Implementation<typeof settingDraftSpec>;

const settingStandsSpec = spec<(seen: EditedValue | null, now: EditedValue | null, asked: EditedValue | null) => SettingStanding>({
  ensures: {
    doneWhenAsAsked: {
      description: 'Nothing is left to write exactly when the factory already holds what is asked',
      condition: ({ input: [, now, asked], output }) => (output === 'done') === (now === asked),
    },
    writtenOnlyOverWhatWasShown: {
      description: 'A save is written exactly when the factory holds what the person was shown, and not yet what they ask',
      condition: ({ input: [seen, now, asked], output }) => (output === 'write') === (now === seen && now !== asked),
    },
  },
});
export type SettingStands = Implementation<typeof settingStandsSpec>;
