/**
 * The Secret, modelled on Kubernetes': a name and several keys, each with a value a person gave, in a factory's namespace. No read serves
 * a value, a mask of one or its length: the object says which keys are set and when, and which are awaited and by whom. A value is written
 * by the write of its one key (`SecretKeyWrite`), and a definition names one by a reference (`EnvValue`), the one spelling every place
 * that takes a value from a Secret uses. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';

/**
 * What a Secret's name and a key's are made of: letters, digits, `-`, `_` and `.`, the first none of them a dot, 128 at most. Both are a
 * segment of a path, and the name is a file's.
 */
export const SECRET_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;

/** The key of a Secret a value is taken from. */
export const SecretKeyRef = Schema.Struct({
  name: Schema.String.annotate({ description: "The Secret's name, in the factory's own namespace." }),
  key: Schema.String.annotate({ description: 'The key of the Secret whose value is given, whole.' }),
}).annotate({ description: 'The key of a Secret a value is taken from.' });
export type SecretKeyRef = typeof SecretKeyRef.Type;

/** A value taken from a key of a Secret, as Kubernetes writes it for a container's variable. */
export const SecretValueFrom = Schema.Struct({
  valueFrom: Schema.Struct({ secretKeyRef: SecretKeyRef }).annotate({ description: 'Where the value comes from.' }),
}).annotate({ description: 'A value taken from a key of a Secret of the factory, which no definition, record or answer ever holds.' });
export type SecretValueFrom = typeof SecretValueFrom.Type;

/** What a name of an environment is given: a plain value, or a key of a Secret. */
export const EnvValue = Schema.Union([Schema.String, SecretValueFrom]).annotate({
  description: 'A plain value, served as written, or valueFrom.secretKeyRef, the key of a Secret whose value is given and never served.',
});
export type EnvValue = typeof EnvValue.Type;

/**
 * The kinds of what names a key of a Secret (`SecretUser`): an MCP server the factory records or added from the library, a step of a
 * workflow it offers, a command node among them, one check of such a step, and a program its template declares.
 */
const SECRET_USER_KINDS = ['McpServer', 'Step', 'Check', 'Program'] as const;

/** What names a key of a Secret, and the variable or header it is given as. */
export const SecretUser = Schema.Struct({
  kind: Schema.Literals(SECRET_USER_KINDS).annotate({ description: 'The kind of what names the key.' }),
  name: Schema.String.annotate({
    description: "Its name: a server's or a program's, `<workflow>/<step>` for a step, `<workflow>/<step>/<check>` for a check.",
  }),
  as: Schema.String.annotate({ description: "The variable the value is given as, or a remote server's header." }),
}).annotate({ description: 'What names a key of a Secret, and the variable or header it is given as.' });
export type SecretUser = typeof SecretUser.Type;

/** The keys of Secrets something is given, each by its variable: what a page says of an `env:`, never a value. */
export const NamedSecrets = Schema.Array(
  Schema.Struct({
    as: Schema.String.annotate({ description: 'The variable the value is given as.' }),
    name: Schema.String.annotate({ description: "The Secret's name." }),
    key: Schema.String.annotate({ description: 'The key of the Secret.' }),
  }),
);

/** One key of a Secret: when its value was set and by whom, and who names it; never the value. */
export const SecretKeyStatus = Schema.Struct({
  key: Schema.String.annotate({ description: "The key's name." }),
  setAt: Schema.NullOr(Schema.String).annotate({
    description: 'When its value was last set, as an ISO 8601 time; null where it has none, and what names it waits.',
  }),
  setBy: Schema.NullOr(Schema.String).annotate({
    description:
      "Who last set its value, as an audit entry names them: a user's name, or system:program:<factory>:<program>; null where it has none, or where it was set before this was kept.",
  }),
  usedBy: Schema.Array(SecretUser).annotate({ description: 'What names the key; empty where nothing does.' }),
}).annotate({ description: 'One key of a Secret: when its value was set and by whom, and who names it, never the value.' });
export type SecretKeyStatus = typeof SecretKeyStatus.Type;

/** A Secret of a factory: its keys that are set, and those named that have no value. */
export const Secret = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Secret').annotate({
    description: 'What the object is: a Secret, values a factory keeps by key and hands to what names them, never served.',
  }),
  metadata: ObjectMeta,
  status: Schema.Struct({
    keys: Schema.Array(SecretKeyStatus).annotate({ description: 'Its keys by name: each that is set, and each that is named and is not.' }),
  }).annotate({ description: 'Which keys are set, when, and which are awaited and by whom.' }),
});
export type Secret = typeof Secret.Type;

/** A page of a factory's Secrets. */
export const SecretList = listOf('Secret', Secret);
export type SecretList = typeof SecretList.Type;

/** The body of a key's write (`PUT …/secrets/<name>/keys/<key>`): the value, whole. No answer, refusal or record repeats it. */
export const SecretKeyWrite = Schema.Struct({
  value: Schema.String.annotate({
    description:
      'The value, whole: not empty, 64 KiB at most, with no NUL and no ${, which a harness would read as a variable of its own. Never served back.',
  }),
}).annotate({ description: "A key's value as a person gives it, which nothing serves back." });
export type SecretKeyWrite = typeof SecretKeyWrite.Type;

/** What a Secret's removal answers: which Secret, and each key still named, whose users wait until it is set again. */
export const SecretRemoved = Schema.Struct({
  name: Schema.String.annotate({ description: 'The Secret removed.' }),
  namespace: Schema.String.annotate({ description: 'The factory it was of.' }),
  awaited: Schema.Array(SecretKeyStatus).annotate({
    description: 'Each of its keys something still names, which now waits for a value; empty where nothing does.',
  }),
}).annotate({ description: 'A Secret removed, and who still names it.' });
export type SecretRemoved = typeof SecretRemoved.Type;
