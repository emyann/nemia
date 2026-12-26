/**
 * An upgrade asked again with what a person pressed of its refusal laid over it (`upgradeAgain`, src/lib/upgradeAgain.ts). The api answers
 * a refused upgrade with its fixes, each naming only what changes (`details.remedies`, `again`); the page holds the rest of what was asked
 * and must send it whole. An add-on is named by a word, as `nemia factory upgrade --add-on` takes it: a word that starts with `/` is a
 * folder or an archive of the api's machine and is sent as a path, any other is the name of an add-on Nemia ships or of one a catalog
 * lists. The digest of a plan is never carried: what is asked is no longer what that plan was read for.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FactoryUpgradeWrite, TemplateGiven } from 'objects';

/**
 * What a press changes of an upgrade: the version, null to keep the one asked; the add-ons and blocks it attaches or moves too, and the
 * add-ons it detaches too, each by its word; the settings' words it is to hold, null to keep those given; and whether it now goes below
 * the version applied.
 */
export type UpgradeChange = {
  readonly to: string | null;
  readonly addOns: readonly string[];
  readonly detach: readonly string[];
  readonly sets: readonly string[] | null;
  readonly downgrade: boolean;
};

/** Whether `given` names the add-on `word` as the api reads it: a path where it starts with `/`, else a name. */
const names = (given: TemplateGiven | undefined, word: string | undefined) =>
  given !== undefined &&
  word !== undefined &&
  (word.startsWith('/') ? 'path' in given && given.path === word : 'name' in given && given.name === word);

/** Whether `now` is the add-on or template `then` was given as: the same name, archive or path. */
const sameGiven = (now: TemplateGiven | undefined, then: TemplateGiven | undefined) => {
  if (now === undefined || then === undefined) return now === undefined && then === undefined;
  if ('name' in then) return 'name' in now && now.name === then.name;
  if ('archive' in then) return 'archive' in now && now.archive === then.archive;
  return 'path' in now && now.path === then.path;
};

/** Whether `now` holds the words of `then`, in their order, and is absent where it is. */
const sameWords = (now: readonly string[] | undefined, then: readonly string[] | undefined) =>
  now === undefined || then === undefined
    ? now === undefined && then === undefined
    : now.length === then.length && now.every((one, i) => one === then.at(i));

const upgradeAgainSpec = spec<(ask: FactoryUpgradeWrite, change: UpgradeChange) => FactoryUpgradeWrite>({
  ensures: {
    addOnsAskedStay: {
      description: 'Every add-on the refused upgrade attached is attached again, as it was given and in its order',
      condition: ({ input: [ask], output }) => (ask.addOns ?? []).every((one, i) => sameGiven((output.addOns ?? []).at(i), one)),
    },
    addOnsPressedAreSent: {
      description: 'Each add-on the press names follows them, a path of the server sent as a path and any other as a name',
      condition: ({ input: [ask, change], output }) =>
        change.addOns.every((word, i) => names((output.addOns ?? []).at((ask.addOns ?? []).length + i), word)),
    },
    noOtherAddOn: {
      description: 'No other add-on is attached',
      condition: ({ input: [ask, change], output }) => (output.addOns ?? []).length === (ask.addOns ?? []).length + change.addOns.length,
    },
    detachesBoth: {
      description: 'The add-ons the refused upgrade detached and those the press names are detached, and no other',
      condition: ({ input: [ask, change], output }) =>
        (output.detach ?? []).length === (ask.detach ?? []).length + change.detach.length &&
        (ask.detach ?? []).every((one, i) => (output.detach ?? []).at(i) === one) &&
        change.detach.every((one, i) => (output.detach ?? []).at((ask.detach ?? []).length + i) === one),
    },
    absentWhereNoneIsAsked: {
      description: 'A list neither the refused upgrade nor the press gives is left out, as is a downgrade nobody asked',
      condition: ({ input: [ask, change], output }) =>
        (output.addOns === undefined) === (ask.addOns === undefined && change.addOns.length === 0) &&
        (output.detach === undefined) === (ask.detach === undefined && change.detach.length === 0) &&
        output.downgrade !== false,
    },
    versionPressedElseAsked: {
      description: 'The version is the one the press names, else the one asked',
      condition: ({ input: [ask, change], output }) => output.to === (change.to ?? ask.to),
    },
    settingsPressedElseAsked: {
      description: 'The settings are those the press makes them, else those given',
      condition: ({ input: [ask, change], output }) => sameWords(output.sets, change.sets === null ? ask.sets : change.sets),
    },
    belowOnlyWhereSaid: {
      description: 'It goes below the version applied exactly where the refused upgrade or the press says so',
      condition: ({ input: [ask, change], output }) => (output.downgrade === true) === (change.downgrade || ask.downgrade === true),
    },
    restStays: {
      description: 'The template, the names given to workflows and the starts accepted or declined are as they were asked',
      condition: ({ input: [ask], output }) =>
        sameGiven(output.template, ask.template) &&
        (output.renames === undefined) === (ask.renames === undefined) &&
        (output.renames ?? []).length === (ask.renames ?? []).length &&
        (ask.renames ?? []).every((one, i) => {
          const now = (output.renames ?? []).at(i);
          return now !== undefined && now.block === one.block && now.name === one.name;
        }) &&
        sameWords(output.accept, ask.accept) &&
        sameWords(output.decline, ask.decline),
    },
    noPlanCarried: {
      description: 'No digest of a plan is carried, since what is asked has changed',
      condition: ({ output }) => output.plan === undefined,
    },
  },
});

/** `upgradeAgain`'s type, which the code takes: it then imports nothing of tsverify. */
export type UpgradeAgain = Implementation<typeof upgradeAgainSpec>;
