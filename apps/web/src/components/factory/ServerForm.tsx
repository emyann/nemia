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
import { Body, Button, TextField } from 'ui/ds';
import { Choice, ChoiceGroup } from 'ui/parts';
import { CutPress, SlideAlong } from '@/components/look';
import type { BuiltinServer, McpServerWrite } from '@/lib/api/factories';
import { draftOf, EMPTY_DRAFT, envOf, SERVER_KINDS, transportOf, writeOf, type ServerDraft, type ServerKind } from '@/lib/serverDraft';

/** How the form writes one field of its draft: the same handler for each, by the field's key. */
type Fills = { draft: ServerDraft; set: (key: Exclude<keyof ServerDraft, 'kind'>) => (value: string) => void };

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
      <TextField label="Address" name="url" value={draft.url} onChange={set('url')} placeholder="https://api.githubcopilot.com/mcp/" />
      <TextField
        label="Transport"
        name="transport"
        value={draft.transport}
        onChange={set('transport')}
        placeholder="http"
        supportingText={<Note known={transportOf(draft) !== null}>http or sse.</Note>}
      />
      <TextField
        label="Headers"
        name="header"
        value={draft.header}
        onChange={set('header')}
        placeholder="X-MCP-Toolsets=actions,repos"
        supportingText={
          <span data-server-header-note>
            <Typed>name=value</Typed>, separated by commas. <Typed>{HEADER_MASK}</Typed> keeps the recorded value.
          </span>
        }
      />
      <TextField
        label="OAuth client id"
        name="clientId"
        value={draft.clientId}
        onChange={set('clientId')}
        placeholder="Iv23li…"
        supportingText="For a server that signs in."
      />
      <TextField label="Callback port" name="callbackPort" value={draft.callbackPort} onChange={set('callbackPort')} placeholder="8791" />
    </>
  );
}

/** A local server's fields: its package and version, the program it starts, its arguments and its environment. */
function LocalFields({ draft, set }: Fills) {
  return (
    <>
      <TextField
        label="Package"
        name="identifier"
        value={draft.identifier}
        onChange={set('identifier')}
        placeholder="@scope/server"
        supportingText="From npm. Nemia installs it once on this machine."
      />
      <TextField
        label="Version"
        name="version"
        value={draft.version}
        onChange={set('version')}
        placeholder="1.2.3"
        supportingText="One exact version."
      />
      <TextField
        label="Command"
        name="command"
        value={draft.command}
        onChange={set('command')}
        supportingText="Optional, for a package with several."
      />
      <TextField
        label="Arguments"
        name="args"
        multiline
        value={draft.args}
        onChange={set('args')}
        supportingText={
          <>
            One a line, an empty one as <Typed>""</Typed>.
          </>
        }
      />
      <TextField
        label="Environment"
        name="env"
        multiline
        value={draft.env}
        onChange={set('env')}
        supportingText={
          <Note known={envOf(draft) !== null}>
            One <Typed>NAME=value</Typed> a line. Plain values only, never a secret.
          </Note>
        }
      />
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
 * @param props.onRecord Called with the server's name and what is recorded of it.
 */
export function ServerForm({
  builtin,
  recorded = [],
  pending,
  recording = false,
  onRecord,
}: {
  builtin: readonly BuiltinServer[];
  recorded?: readonly BuiltinServer[];
  pending: boolean;
  recording?: boolean;
  onRecord: (server: string, body: McpServerWrite) => void;
}) {
  const [draft, setDraft] = useState<ServerDraft>(EMPTY_DRAFT);
  const set: Fills['set'] = (key) => (value) => setDraft((was) => ({ ...was, [key]: value }));
  const body = writeOf(draft);
  const name = draft.name.trim();
  const held = pending || body === null || name === '';
  const send = () => {
    if (!held) onRecord(name, body);
  };
  const Fields = draft.kind === 'local' ? LocalFields : RemoteFields;
  return (
    <form
      data-server-form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <Fill data-server-builtin word="Built in:" servers={builtin} onFill={(one) => setDraft(draftOf(one))} />
      <Fill data-server-recorded word="Recorded:" servers={recorded} onFill={(one) => setDraft(draftOf(one))} />
      <ChoiceGroup<ServerKind> aria-label="Kind of server" value={draft.kind} onChange={(kind) => setDraft((was) => ({ ...was, kind }))}>
        <Choice id="remote">Remote</Choice>
        <Choice id="local">Local</Choice>
      </ChoiceGroup>
      <TextField
        label="Name"
        name="name"
        value={draft.name}
        onChange={set('name')}
        placeholder="github"
        supportingText="Letters, digits, - and _."
      />
      <SlideAlong at={draft.kind} strip={SERVER_KINDS} className="flex flex-col gap-4">
        <Fields draft={draft} set={set} />
      </SlideAlong>
      <CutPress pending={recording} isDisabled={held} onPress={send} className="self-start">
        Record
      </CutPress>
    </form>
  );
}
