/**
 * The form that records an MCP server for a factory: remote, by its address, or local, by its package at an exact version. A press on
 * the other kind slides its fields in along the choice, and keeps what was typed of both.
 *
 * The api refuses an `Authorization` header in its own words: nothing a person types enters the record, and a server's own sign-in is the
 * road for a credential. **A header's value is never shown**: a recorded server loaded back carries the mask (`HEADER_MASK`), which sent
 * back unchanged keeps the value the record holds.
 */
import { useState, type ReactNode } from 'react';
import { HEADER_MASK } from 'objects';
import { Body, Button } from 'ui/ds';
import { Choice, ChoiceGroup, Refusal } from 'ui/parts';
import { Form, FormField, FormFields, SlideAlong } from '@/components/look';
import type { BuiltinServer, McpServerWrite } from '@/lib/api/factories';
import {
  draftOf,
  EMPTY_DRAFT,
  envOf,
  SERVER_KINDS,
  transportOf,
  writeOf,
  type SecretDraft,
  type ServerDraft,
  type ServerKind,
} from '@/lib/serverDraft';

/** How the form writes one field of its draft: the same handler for each, by the field's key. */
type Fills = {
  draft: ServerDraft;
  set: (key: Exclude<keyof ServerDraft, 'kind' | 'secrets'>) => (value: string) => void;
  setSecrets: (secrets: readonly SecretDraft[]) => void;
};

/** A word to be typed as it is. */
const Typed = ({ children }: { children: ReactNode }) => (
  <Body size="small" component="span" className="font-mono">
    {children}
  </Body>
);

/** A field's note, in the failure's ink while what is typed is none it takes. */
const Note = ({ known, children }: { known: boolean; children: ReactNode }) => (
  <span className={known ? undefined : 'text-failure'}>{children}</span>
);

/** A remote server's fields: its address and transport, its headers, and the OAuth client it signs in as. No secret. */
function RemoteFields({ draft, set }: Fills) {
  return (
    <>
      <FormField label="Address" name="url" value={draft.url} onChange={set('url')} placeholder="https://api.githubcopilot.com/mcp/" />
      <FormField
        label="Transport"
        name="transport"
        value={draft.transport}
        onChange={set('transport')}
        placeholder="http"
        hint={<Note known={transportOf(draft) !== null}>http or sse.</Note>}
      />
      <FormField
        label="Headers"
        name="header"
        value={draft.header}
        onChange={set('header')}
        placeholder="X-MCP-Toolsets=actions,repos"
        hint={
          <span data-server-header-note>
            <Typed>name=value</Typed>, separated by commas. <Typed>{HEADER_MASK}</Typed> keeps the recorded value.
          </span>
        }
      />
      <FormField
        label="OAuth client id"
        name="clientId"
        value={draft.clientId}
        onChange={set('clientId')}
        placeholder="Iv23li…"
        hint="For a server that signs in."
      />
      <FormField label="Callback port" name="callbackPort" value={draft.callbackPort} onChange={set('callbackPort')} placeholder="8791" />
    </>
  );
}

/** The variables given from a Secret, a row each: the variable, the Secret and the key. */
function SecretFields({ draft: { secrets }, setSecrets }: Pick<Fills, 'draft' | 'setSecrets'>) {
  const at = (row: number, part: Partial<SecretDraft>) => setSecrets(secrets.map((one, i) => (i === row ? { ...one, ...part } : one)));
  return (
    <div role="group" aria-label="Secrets" data-server-secrets className="col-span-full @container flex min-w-0 flex-col gap-3">
      {secrets.map((one, i) => (
        <div key={i} className="grid min-w-0 grid-cols-1 items-start gap-3 @md:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
          <FormField label="Variable" name={`secret-as-${i}`} value={one.as} onChange={(as) => at(i, { as })} placeholder="TOKEN" />
          <FormField label="Secret" name={`secret-name-${i}`} value={one.name} onChange={(name) => at(i, { name })} placeholder="github" />
          <FormField label="Key" name={`secret-key-${i}`} value={one.key} onChange={(key) => at(i, { key })} placeholder="token" />
          <span className="@md:self-center">
            <Button
              variant="outlined"
              size="xsmall"
              aria-label={`Remove ${one.as || 'variable'}`}
              onPress={() => setSecrets(secrets.filter((_, row) => row !== i))}
            >
              Remove
            </Button>
          </span>
        </div>
      ))}
      <span>
        <Button variant="outlined" size="xsmall" onPress={() => setSecrets([...secrets, { as: '', name: '', key: '' }])}>
          Use a secret
        </Button>
      </span>
    </div>
  );
}

/** A local server's fields: its package and version, the program it starts, its arguments, its environment and its secrets. */
function LocalFields({ draft, set, setSecrets }: Fills) {
  return (
    <>
      <FormField
        label="Package"
        name="identifier"
        value={draft.identifier}
        onChange={set('identifier')}
        placeholder="@scope/server"
        hint="From npm. Nemia installs it once on this machine."
      />
      <FormField
        label="Version"
        name="version"
        value={draft.version}
        onChange={set('version')}
        placeholder="1.2.3"
        hint="One exact version."
      />
      <FormField
        label="Command"
        name="command"
        value={draft.command}
        onChange={set('command')}
        hint="Optional, for a package with several."
      />
      <FormField
        label="Arguments"
        name="args"
        area="medium"
        value={draft.args}
        onChange={set('args')}
        hint={
          <>
            One a line, an empty one as <Typed>""</Typed>.
          </>
        }
      />
      <FormField
        label="Environment"
        name="env"
        area="medium"
        value={draft.env}
        onChange={set('env')}
        hint={
          <Note known={envOf(draft) !== null}>
            One <Typed>NAME=value</Typed> a line. To give a secret, name one.
          </Note>
        }
      />
      <SecretFields draft={draft} setSecrets={setSecrets} />
    </>
  );
}

/** A row of servers whose press fills the form. */
function Fill({
  word,
  servers,
  onFill,
  ...marks
}: {
  word: string;
  servers: readonly BuiltinServer[];
  onFill: (server: BuiltinServer) => void;
  'data-server-builtin'?: boolean;
  'data-server-recorded'?: boolean;
}) {
  if (servers.length === 0) return null;
  return (
    <div {...marks} className="flex flex-wrap items-center gap-2">
      <Body size="medium" component="span" colorRole="on-surface-variant">
        {word}
      </Body>
      {servers.map((one) => (
        <Button key={one.name} variant="outlined" size="xsmall" onPress={() => onFill(one)}>
          {one.name}
        </Button>
      ))}
    </div>
  );
}

/**
 * The form. Record is off while a change is out or a field it needs is missing.
 * @param props.builtin Nemia's own servers and your library's, a press on which fills the form.
 * @param props.recorded The factory's recorded servers, the same.
 * @param props.pending Whether a change is out.
 * @param props.recording Whether the change out is this form's.
 * @param props.error Why the last record was refused, said above Record.
 * @param props.onRecord Called with the server's name and what is recorded of it.
 */
export function ServerForm({
  builtin,
  recorded = [],
  pending,
  recording = false,
  error = null,
  onRecord,
}: {
  builtin: readonly BuiltinServer[];
  recorded?: readonly BuiltinServer[];
  pending: boolean;
  recording?: boolean;
  error?: Error | null;
  onRecord: (server: string, body: McpServerWrite) => void;
}) {
  const [draft, setDraft] = useState<ServerDraft>(EMPTY_DRAFT);
  const set: Fills['set'] = (key) => (value) => setDraft((was) => ({ ...was, [key]: value }));
  const setSecrets: Fills['setSecrets'] = (secrets) => setDraft((was) => ({ ...was, secrets }));
  const body = writeOf(draft);
  const name = draft.name.trim();
  const held = pending || body === null || name === '';
  const send = () => {
    if (!held) onRecord(name, body);
  };
  const Fields = draft.kind === 'local' ? LocalFields : RemoteFields;
  return (
    <Form
      data-server-form
      refusal={error && <Refusal error={error} not="Not recorded" />}
      action={{ label: 'Record', onSend: send, pending: recording, isDisabled: held }}
    >
      <Fill data-server-builtin word="Built in:" servers={builtin} onFill={(one) => setDraft(draftOf(one))} />
      <Fill data-server-recorded word="Recorded:" servers={recorded} onFill={(one) => setDraft(draftOf(one))} />
      <ChoiceGroup<ServerKind> aria-label="Kind of server" value={draft.kind} onChange={(kind) => setDraft((was) => ({ ...was, kind }))}>
        <Choice id="remote">Remote</Choice>
        <Choice id="local">Local</Choice>
      </ChoiceGroup>
      <FormFields>
        <FormField
          label="Name"
          name="name"
          value={draft.name}
          onChange={set('name')}
          placeholder="github"
          hint="Letters, digits, - and _."
        />
        <SlideAlong at={draft.kind} strip={SERVER_KINDS}>
          <FormFields>
            <Fields draft={draft} set={set} setSecrets={setSecrets} />
          </FormFields>
        </SlideAlong>
      </FormFields>
    </Form>
  );
}
