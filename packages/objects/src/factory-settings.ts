/**
 * A factory's settings as the api serves them (`status.settings` of `GET /api/factories/<name>?include=settings`): each setting the
 * factory declares with its type, its default, the value the factory holds and who reads it, the version of the Factory a change of one
 * is proposed at, and whether the caller's own change would be approved. Plain Schemas of JSON.
 */
import { Schema } from 'effect';
import { SETTING_READERS, SETTING_TYPES } from './words.ts';
import { SettingChoice } from './workflow-output.ts';

const settingValue = Schema.Union([Schema.String, Schema.Number, Schema.Boolean]);

/** One reader of a setting. */
export const SettingReader = Schema.Struct({
  kind: Schema.Literals(SETTING_READERS).annotate({
    description: 'What reads it: a step, a workflow (the machine needs of its page), an agent, a program, or the factory itself.',
  }),
  name: Schema.String.annotate({ description: 'The name of the step, workflow, agent, program or factory that reads it.' }),
  workflow: Schema.NullOr(Schema.String).annotate({ description: 'The workflow a step is in; null for any other reader.' }),
});
export type SettingReader = typeof SettingReader.Type;

/** One setting a factory declares, as it stands. */
export const FactorySetting = Schema.Struct({
  name: Schema.String.annotate({ description: "The setting's name." }),
  type: Schema.Literals(SETTING_TYPES).annotate({ description: 'The type its value takes: string, number or boolean.' }),
  description: Schema.String.annotate({ description: 'What it is for, as its declaration says.' }),
  group: Schema.NullOr(Schema.String).annotate({ description: 'The heading it is read under; null where its declaration names none.' }),
  default: Schema.NullOr(settingValue).annotate({
    description: 'The value used where the factory holds none; null where it has no default.',
  }),
  oneOf: Schema.NullOr(Schema.Array(SettingChoice)).annotate({
    description: 'The values it takes, each with what it means; null where it takes any of its type.',
  }),
  value: Schema.NullOr(settingValue).annotate({ description: 'The value the factory holds; null where it holds none.' }),
  readers: Schema.Array(SettingReader).annotate({
    description: 'What of the factory reads it, each once; empty where nothing found does.',
  }),
});
export type FactorySetting = typeof FactorySetting.Type;

/** A file whose settings could not be read. */
export const SettingsUnread = Schema.Struct({
  file: Schema.String.annotate({ description: 'The file, by its path in the factory or its template.' }),
  message: Schema.String.annotate({ description: 'Why it could not be read, and what to do about it.' }),
});
export type SettingsUnread = typeof SettingsUnread.Type;

/** The settings of the factory `factory`, and who reads each. */
export const FactorySettings = Schema.Struct({
  factory: Schema.String.annotate({ description: 'The factory.' }),
  resourceVersion: Schema.String.annotate({
    description: 'The version of the Factory they were read at, which a proposal of a change names.',
  }),
  savesApproved: Schema.Boolean.annotate({ description: "Whether the caller's own proposal of a change would be approved by the caller." }),
  settings: Schema.Array(FactorySetting).annotate({ description: 'Every setting the factory declares, by name.' }),
  unread: Schema.Array(SettingsUnread).annotate({
    description: 'The files whose settings could not be read, so a setting with no reader may still be read by one of them.',
  }),
}).annotate({ identifier: 'FactorySettings', description: 'The settings the factory declares, each with its value and what reads it.' });
export type FactorySettings = typeof FactorySettings.Type;
