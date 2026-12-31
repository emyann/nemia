/**
 * The form that records an MCP server, as a person fills it: its fields as typed (`ServerDraft`), a recorded server put back into them
 * (`draftOf`), and what they record (`writeOf`), which sends the fields of the kind chosen alone.
 */
import { Option, Schema } from 'effect';
import { type EnvValue, LOCAL_TRANSPORT, MCP_TRANSPORTS, type McpServerWrite, SECRET_NAME } from 'objects';
import type { BuiltinServer } from './api/factories.ts';

/** The kinds of a server, in the order the form offers them. */
export const SERVER_KINDS = ['remote', 'local'] as const;
export type ServerKind = (typeof SERVER_KINDS)[number];

/** A variable given a key of one of the factory's Secrets, as typed. */
export type SecretDraft = { as: string; name: string; key: string };

/** An environment as typed: its plain variables, a line each, and those given from a Secret. */
export type EnvDraft = { readonly env: string; readonly secrets: readonly SecretDraft[] };

/** The form's fields as typed, both kinds' at once, so a change of kind loses none. */
export type ServerDraft = {
  kind: ServerKind;
  name: string;
  url: string;
  transport: string;
  header: string;
  clientId: string;
  callbackPort: string;
  identifier: string;
  version: string;
  command: string;
  args: string;
  env: string;
  secrets: readonly SecretDraft[];
};

/** A form nobody has filled. */
export const EMPTY_DRAFT: ServerDraft = {
  kind: 'remote',
  name: '',
  url: '',
  transport: 'http',
  header: '',
  clientId: '',
  callbackPort: '',
  identifier: '',
  version: '',
  command: '',
  args: '',
  env: '',
  secrets: [],
};

/** The text a line that is one JSON string holds; null for any other line, which is read as it is typed. */
const quotedText = (line: string) => Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.String))(line));

/**
 * `text` as one line that says it whole: as it is, or in quotes, as JSON writes it, where it is blank, breaks a line or would itself read
 * as quoted.
 * @param text An argument, or an environment value.
 */
export const lineOf = (text: string) =>
  text.trim() === '' || /[\r\n]/.test(text) || quotedText(text) !== null ? JSON.stringify(text) : text;

/** What `line` says: `lineOf` read back. */
const textOf = (line: string) => quotedText(line) ?? line;

/** The variables of an environment, each `plain` or given from a `secret`. */
const partsOf = (env: Readonly<Record<string, EnvValue>> | undefined) => {
  const plain: { as: string; value: string }[] = [];
  const secrets: SecretDraft[] = [];
  for (const [as, value] of Object.entries(env ?? {}))
    if (typeof value === 'string') plain.push({ as, value });
    else secrets.push({ as, ...value.valueFrom.secretKeyRef });
  return { plain, secrets };
};

/** Each plain variable as its `NAME=value` line. */
const plainLines = (env: Readonly<Record<string, EnvValue>> | undefined) =>
  partsOf(env).plain.map(({ as, value }) => `${as}=${lineOf(value)}`);

/**
 * Each variable of an environment as a line: `NAME=value`, and `NAME from secret/key` for one given from a Secret.
 * @param env The environment, by name.
 */
export const envLines = (env: Readonly<Record<string, EnvValue>> | undefined) => [
  ...plainLines(env),
  ...partsOf(env).secrets.map(({ as, name, key }) => `${as} from ${name}/${key}`),
];

const pairs = (values: Readonly<Record<string, string>> | undefined) => Object.entries(values ?? {}).map(([k, v]) => `${k}=${v}`);

/**
 * `server` as a draft: the facts held of it, so a person types none again; each header's value is the mask it was read with, which sent
 * back keeps the value stored.
 * @param server A builtin or a recorded server.
 */
export const draftOf = (server: BuiltinServer) =>
  ({
    ...EMPTY_DRAFT,
    kind: server.type === LOCAL_TRANSPORT ? 'local' : 'remote',
    name: server.name,
    url: server.url ?? '',
    transport: server.type === LOCAL_TRANSPORT ? EMPTY_DRAFT.transport : server.type,
    header: pairs(server.headers).join(', '),
    clientId: server.oauth?.clientId ?? '',
    callbackPort: server.oauth?.callbackPort === undefined ? '' : String(server.oauth.callbackPort),
    identifier: server.package?.identifier ?? '',
    version: server.package?.version ?? '',
    command: server.command ?? '',
    args: (server.args ?? []).map(lineOf).join('\n'),
    env: plainLines(server.env).join('\n'),
    secrets: partsOf(server.env).secrets,
  }) satisfies ServerDraft;

/**
 * The transport `draft` names, `http` where none is typed; null for a word the api takes no server from.
 * @param draft The form's fields.
 */
export const transportOf = (draft: ServerDraft) => {
  const typed = draft.transport.trim() || 'http';
  return MCP_TRANSPORTS.find((one) => one === typed) ?? null;
};

/** `name=value` split at its first `=`; null for one with none. */
const pairOf = (one: string) => {
  const at = one.indexOf('=');
  return (at <= 0 ? null : [one.slice(0, at).trim(), one.slice(at + 1)]) satisfies [string, string] | null;
};

/** The lines of `text` that say something. */
const linesOf = (text: string) => text.split(/\r?\n/).filter((line) => line.trim() !== '');

/**
 * The environment `draft` writes, one `NAME=value` a line; null where a line is none.
 * @param draft The form's fields.
 */
export const envOf = (draft: Pick<EnvDraft, 'env'>) => {
  const read = linesOf(draft.env).map(pairOf);
  const whole = read.filter((one) => one !== null);
  return whole.length === read.length ? Object.fromEntries(whole.map(([name, value]) => [name, textOf(value)])) : null;
};

/**
 * The variables `draft` gives from a Secret, a row left blank not counted; null while one is unfinished, or named twice.
 * @param draft The form's fields.
 */
const secretEnvOf = (draft: EnvDraft) => {
  const rows = draft.secrets
    .map(({ as, name, key }) => ({ as: as.trim(), name: name.trim(), key: key.trim() }))
    .filter(({ as, name, key }) => as + name + key !== '');
  const taken = new Set(Object.keys(envOf(draft) ?? {}));
  for (const { as, name, key } of rows) {
    if (as === '' || taken.has(as) || !SECRET_NAME.test(name) || !SECRET_NAME.test(key)) return null;
    taken.add(as);
  }
  return Object.fromEntries(rows.map(({ as, name, key }) => [as, { valueFrom: { secretKeyRef: { name, key } } }]));
};

/**
 * An environment as typed: its plain variables a line each, and a row for each given from a Secret.
 * @param env The environment, by name; undefined for none.
 */
export const envDraftOf = (env: Readonly<Record<string, EnvValue>> | undefined) =>
  ({ env: plainLines(env).join('\n'), secrets: partsOf(env).secrets }) satisfies EnvDraft as EnvDraft;

/** A key of no Secret, which every check of an environment refuses: what a variable that cannot be saved as it is typed is sent as. */
const UNREAD: EnvValue = { valueFrom: { secretKeyRef: { name: '', key: '' } } };

/**
 * The environment `draft` says: each variable that reads as it is typed, and one no check takes in place of a line with no `=`, an
 * unfinished row or a variable named twice, so the save is refused by its name and nothing typed is dropped in silence.
 * @param draft The fields as typed.
 */
export const envTyped = (draft: EnvDraft) => {
  const plain = linesOf(draft.env).map((line) => {
    const pair = pairOf(line);
    return { as: pair?.[0] ?? line.trim(), value: pair === null ? UNREAD : textOf(pair[1]) };
  });
  const given = draft.secrets
    .filter(({ as, name, key }) => (as + name + key).trim() !== '')
    .map(({ as, name, key }) => ({ as: as.trim(), value: { valueFrom: { secretKeyRef: { name: name.trim(), key: key.trim() } } } }));
  const typed: readonly { readonly as: string; readonly value: EnvValue }[] = [...plain, ...given];
  const twice = (as: string) => typed.filter((one) => one.as === as).length > 1;
  return Object.fromEntries(typed.map(({ as, value }) => [as, twice(as) ? UNREAD : value])) satisfies Record<string, EnvValue>;
};

/** What the fields of a remote server record; null while one it needs is missing or says no transport. */
const remoteOf = (draft: ServerDraft) => {
  const type = transportOf(draft);
  const url = draft.url.trim();
  if (type === null || url === '') return null;
  const headers = Object.fromEntries(
    draft.header
      .split(',')
      .map((one) => pairOf(one.trim()))
      .filter((one) => one !== null)
      .map(([name, value]) => [name, value.trim()]),
  );
  const clientId = draft.clientId.trim();
  const port = draft.callbackPort.trim();
  return {
    url,
    type,
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(clientId ? { oauth: { clientId, ...(port ? { callbackPort: Number(port) } : {}) } } : {}),
  } satisfies McpServerWrite;
};

/** What the fields of a local server record; null while its package or its version is missing, or a variable of its environment is none. */
const localOf = (draft: ServerDraft) => {
  const [plain, given] = [envOf(draft), secretEnvOf(draft)];
  const [identifier, version, command] = [draft.identifier.trim(), draft.version.trim(), draft.command.trim()];
  const args = linesOf(draft.args).map(textOf);
  if (identifier === '' || version === '' || plain === null || given === null) return null;
  const env = { ...plain, ...given };
  return {
    type: LOCAL_TRANSPORT,
    package: { registryType: 'npm', identifier, version },
    ...(command ? { command } : {}),
    ...(args.length ? { args } : {}),
    ...(Object.keys(env).length ? { env } : {}),
  } satisfies McpServerWrite;
};

/**
 * What `draft` records, of the kind chosen alone; null while it cannot be sent.
 * @param draft The form's fields.
 */
export const writeOf = (draft: ServerDraft) => (draft.kind === 'local' ? localOf(draft) : remoteOf(draft));
