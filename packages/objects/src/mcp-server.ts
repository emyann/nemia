/**
 * The McpServer: an MCP server a factory records, served as an object in the factory's namespace. Its `spec` is the record: of a remote
 * one its transport, its url, its headers, each served as written or by the key of the Secret that gives it, and its OAuth client; of a
 * local one (`LOCAL_TRANSPORT`) the package Nemia installs on this machine, the program of it to start, its arguments and its environment.
 * One flat object, as Kubernetes writes a spec of several forms, and a write that mixes them is refused. Its `status` is the state its
 * harness reports now, or where a local one's package stands, absent on a builtin server Nemia offers (`/api/mcpservers`), which no
 * namespace holds. A factory's list holds what it records and the servers it added from the library, each of those marked by
 * `status.origin`.
 *
 * Beside it, the body a write is sent (`McpServerWrite`) and the answers of a sign-in (`SignInStarted`, `SignInState`, `SignedOut`).
 * Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, describedNumber, listOf } from './meta.ts';
import { EnvValue } from './secret.ts';
import { FactoryWritten } from './written.ts';
import {
  LOCAL_TRANSPORT,
  MCP_STATES,
  MCP_TRANSPORTS,
  PACKAGE_REGISTRIES,
  SERVER_INSTALL_PHASES,
  SIGN_IN_ENDINGS,
  SIGN_IN_ROUTES,
  SIGN_IN_STATES,
} from './words.ts';
import { CATALOG_TRUSTS } from './catalog-words.ts';

/** The OAuth client a server signs in with: its id, and the port its callback listens on, where it names one. */
export const McpServerOAuth = Schema.Struct({
  clientId: Schema.String.annotate({ description: 'The OAuth client id the server signs in with.' }),
  callbackPort: Schema.optionalKey(describedNumber('The port its callback listens on; absent where it names none.')),
});
export type McpServerOAuth = typeof McpServerOAuth.Type;

/** A local server's package, by the MCP registry's own words: the registry, the package's name there, and one exact version of it. */
export const McpServerPackage = Schema.Struct({
  registryType: Schema.Literals(PACKAGE_REGISTRIES).annotate({ description: 'The registry the package is installed from.' }),
  identifier: Schema.String.annotate({ description: "The package's name in its registry." }),
  version: Schema.String.annotate({ description: 'The exact version installed.' }),
});
export type McpServerPackage = typeof McpServerPackage.Type;

/** How a local server is started, as a record and a write hold it. */
const started = {
  command: Schema.optionalKey(
    Schema.String.annotate({ description: "Which of a local server's package's programs to start; absent for the package's own." }),
  ),
  args: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: "A local server's arguments, one an entry; `${WF_STEP_FILES}` and `${WF_WORKSPACE}` are the step's two folders.",
    }),
  ),
  env: Schema.optionalKey(
    Schema.Record(Schema.String, EnvValue).annotate({
      description:
        "A local server's environment by name: a plain value, served as written, or a secret by the key of a Secret that holds it (valueFrom.secretKeyRef), given to the server's process alone.",
    }),
  ),
};

/** Every transport a server is recorded with: a remote one's, or a local one's. */
const TRANSPORTS = [...MCP_TRANSPORTS, LOCAL_TRANSPORT] as const;

/**
 * A server as a factory records it: a remote one's transport, url, headers by name (each plain or a key of a Secret) and OAuth client,
 * or a local one's package, program, arguments and environment.
 */
export const McpServerSpec = Schema.Struct({
  type: Schema.Literals(TRANSPORTS).annotate({
    description: "The server's transport: http or sse for a remote server, stdio for a local one.",
  }),
  url: Schema.optionalKey(Schema.String.annotate({ description: "A remote server's url; absent on a local one." })),
  headers: Schema.optionalKey(
    Schema.Record(Schema.String, EnvValue).annotate({
      description:
        'Its headers by name, each served as written or, where a key of a Secret gives it whole, by that key; absent where it has none.',
    }),
  ),
  oauth: Schema.optionalKey(McpServerOAuth.annotate({ description: 'The OAuth client it signs in with; absent where it uses none.' })),
  package: Schema.optionalKey(
    McpServerPackage.annotate({ description: 'The package a local server is, installed once on this machine; absent on a remote one.' }),
  ),
  ...started,
}).annotate({
  description:
    'The server as the factory records it: a remote one by its url, headers (each plain text, or the key of a Secret its value is in) and OAuth client, a local one by its package, command, arguments and environment.',
});
export type McpServerSpec = typeof McpServerSpec.Type;

/**
 * What a server is, in one line: a remote one's url, or a local one's package at its version; empty for a spec that names neither.
 * @param spec The server's spec, as served or as recorded.
 */
export const serverTarget = (spec: Pick<McpServerSpec, 'url' | 'package'>) =>
  spec.package === undefined ? (spec.url ?? '') : `${spec.package.identifier}@${spec.package.version}`;

/** Where a library server installed by a plugin came from, and what it is pinned to. */
export const ServerInstalled = Schema.Struct({
  plugin: Schema.String.annotate({ description: 'The plugin that installed the server, as <plugin>@<catalog>.' }),
  catalog: Schema.optionalKey(
    Schema.Struct({
      name: Schema.String.annotate({ description: 'The name of the catalog the plugin was installed from.' }),
      trust: Schema.Literals(CATALOG_TRUSTS).annotate({
        description: "The catalog's trust label now, which changes nothing an install does.",
      }),
    }).annotate({ description: 'The catalog the plugin came from, with its trust label; absent where it was removed.' }),
  ),
  url: Schema.String.annotate({ description: 'The repository the plugin was fetched from.' }),
  ref: Schema.String.annotate({ description: 'The branch or tag the plugin was read at.' }),
  commit: Schema.String.annotate({ description: 'The commit the plugin was installed or last updated at.' }),
  path: Schema.String.annotate({ description: "The plugin's folder in its repository; empty for the root." }),
  license: Schema.NullOr(Schema.String).annotate({ description: 'The license the plugin names; null where it names none.' }),
  digest: Schema.String.annotate({ description: 'The digest of the server as it was installed.' }),
  edited: Schema.Boolean.annotate({
    description: 'Whether the server in the library differs from what was installed: an edit, which an update never writes over unseen.',
  }),
}).annotate({
  description:
    'Where a library server was installed from: the plugin and its catalog, the commit it is pinned to and whether it was edited.',
});
export type ServerInstalled = typeof ServerInstalled.Type;

/** Where a local server's package stands on this machine, and why it failed. */
export const McpServerInstall = Schema.Struct({
  phase: Schema.Literals(SERVER_INSTALL_PHASES).annotate({ description: "Where the package's install stands." }),
  message: Schema.optionalKey(Schema.String.annotate({ description: 'Why it failed; absent where it did not.' })),
});
export type McpServerInstall = typeof McpServerInstall.Type;

/** The state the server's harness reports now, its tools counted, and why it failed; `state` absent where it could not be read. */
export const McpServerStatus = Schema.Struct({
  state: Schema.optionalKey(
    Schema.Literals(MCP_STATES).annotate({
      description:
        "The state the server's harness reports now; absent where it could not be read, and on a local server, never started to ask.",
    }),
  ),
  install: Schema.optionalKey(
    McpServerInstall.annotate({
      description:
        "Where a local server's package stands on this machine; absent on a remote one, and on a library server no factory asks for.",
    }),
  ),
  tools: Schema.optionalKey(describedNumber('How many tools the server offers.')),
  error: Schema.optionalKey(Schema.String.annotate({ description: 'Why it failed; absent where it did not.' })),
  origin: Schema.optionalKey(
    Schema.Literals(['user', 'builtin']).annotate({
      description: "Where a library server is kept: the user library, or Nemia's builtins; absent on a factory's own server.",
    }),
  ),
  factories: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: "The factories that add a library server, which a removal of it is refused for; absent on a factory's own server.",
    }),
  ),
  installed: Schema.optionalKey(ServerInstalled),
});
export type McpServerStatus = typeof McpServerStatus.Type;

/** An MCP server, as an object: a builtin one carries its spec alone; a write's answer says what it wrote (`written`). */
export const McpServer = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('McpServer').annotate({
    description: 'What the object is: an McpServer, an MCP server a factory records for its agents, remote or local.',
  }),
  metadata: ObjectMeta,
  spec: McpServerSpec,
  status: Schema.optionalKey(
    McpServerStatus.annotate({
      description: "The state the server's harness reports now, its tools counted, and why it failed; absent on a builtin server.",
    }),
  ),
  written: Schema.optionalKey(FactoryWritten),
});
export type McpServer = typeof McpServer.Type;

/** A page of a factory's servers, or of Nemia's builtin ones. */
export const McpServerList = listOf('McpServer', McpServer);
export type McpServerList = typeof McpServerList.Type;

/**
 * A server recorded (`PUT …/mcpservers/<name>`): a remote one's url, transport, headers by name and OAuth client, or a local one's
 * package, program, arguments and environment. Its package is read loosely, so the refusal that says what to write answers a part left out
 * or misspelled. A header is plain text, or names the key of a Secret that gives it whole; `Authorization` is taken by a key alone.
 */
export const McpServerWrite = Schema.Struct({
  type: Schema.optionalKey(
    Schema.Literals(TRANSPORTS).annotate({
      description: 'The transport; where none is given, stdio for a server with a package and no url, else http.',
    }),
  ),
  url: Schema.optionalKey(Schema.String.annotate({ description: "A remote server's url." })),
  headers: Schema.optionalKey(
    Schema.Record(Schema.String, EnvValue).annotate({
      description:
        'Its headers by name, each plain text, served as written, or the key of a Secret that gives it whole; Authorization by a key alone.',
    }),
  ),
  oauth: Schema.optionalKey(McpServerOAuth.annotate({ description: 'The OAuth client it signs in with.' })),
  package: Schema.optionalKey(
    Schema.Struct({
      registryType: Schema.optionalKey(Schema.String.annotate({ description: 'The registry the package is installed from: npm.' })),
      identifier: Schema.optionalKey(Schema.String.annotate({ description: "The package's name in its registry." })),
      version: Schema.optionalKey(Schema.String.annotate({ description: 'One exact version, like 1.2.3: no range and no tag.' })),
    }).annotate({ description: 'The package a local server is, which Nemia installs once on this machine.' }),
  ),
  ...started,
});
export type McpServerWrite = typeof McpServerWrite.Type;

const [DEVICE_ROUTE, BROWSER_ROUTE] = SIGN_IN_ROUTES;

/**
 * A sign-in started, by the road its provider offers: a code to type at the provider's page (`device`), or an address to open
 * (`browser`), with when the sign-in stops waiting.
 */
export const SignInStarted = Schema.Union([
  Schema.Struct({
    route: Schema.Literal(DEVICE_ROUTE).annotate({ description: 'The road: a code the person types at the provider.' }),
    userCode: Schema.String.annotate({ description: 'The code the person types at the provider.' }),
    verificationUri: Schema.String.annotate({ description: 'The provider’s page the person types the code at.' }),
    until: Schema.String.annotate({ description: 'When the code stops being good, as an ISO 8601 time.' }),
  }),
  Schema.Struct({
    route: Schema.Literal(BROWSER_ROUTE).annotate({ description: 'The road: an address the person opens in their browser.' }),
    authUrl: Schema.String.annotate({ description: 'The address the person opens to sign in.' }),
    until: Schema.String.annotate({ description: 'When the sign-in stops waiting, as an ISO 8601 time.' }),
  }),
]);
export type SignInStarted = typeof SignInStarted.Type;

/**
 * Where a server's sign-in stands: its word, when a waiting one stops waiting, why a failed one failed, and, while one waits, what it
 * answered when it started.
 */
export const SignInState = Schema.Struct({
  state: Schema.Literals(SIGN_IN_STATES).annotate({ description: "Where the server's sign-in stands." }),
  until: Schema.optionalKey(Schema.String.annotate({ description: 'When a waiting sign-in stops waiting, as an ISO 8601 time.' })),
  why: Schema.optionalKey(Schema.String.annotate({ description: 'Why a failed sign-in failed.' })),
  started: Schema.optionalKey(
    SignInStarted.annotate({ description: 'What a waiting sign-in answered when it started: the code or the address to draw again.' }),
  ),
});
export type SignInState = typeof SignInState.Type;

/**
 * The address a person's browser was sent back to once they approved a server's sign-in, pasted to complete it where the daemon's own
 * machine could not receive it. It carries a one-time code: never logged, journalled or written to the feed.
 */
export const SignInCallback = Schema.Struct({
  url: Schema.String.annotate({
    description: "The address the person's browser was sent back to once they approved the sign-in; it carries a one-time code.",
  }),
});
export type SignInCallback = typeof SignInCallback.Type;

/** A server's sign-in ended: how. */
export const SignedOut = Schema.Struct({
  ended: Schema.Literals(SIGN_IN_ENDINGS).annotate({
    description: 'How the sign-in ended: a waiting one cancelled, or the one the server held removed.',
  }),
});
export type SignedOut = typeof SignedOut.Type;
