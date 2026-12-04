/**
 * A factory's own MCP servers, on its MCP page: each server the factory records, with the state its harness reports now, and a
 * form to record a remote one. A server is removed from its row.
 *
 * **The state is read on load and on a press, never on the board's poll.** Reading one spawns a short-lived harness session, so the
 * query is unpolled (`factoryServersQuery`), "Check again" is how a chip is refreshed, and a sign-in or sign-out that completes
 * reads it once (`ServerSignIn`): a chip may be a few minutes old, and says so.
 * A state that could not be read is drawn as unread, in rest — an absence read off a failed look is not an absence — never as a
 * server that needs a sign-in.
 *
 * The form takes a **remote** server only, and refuses an `Authorization` header in the api's own words: nothing a person types enters
 * the record, and a server's own sign-in is the road for a credential. Every other header is kept, and a line beside the field says a
 * header changed after a sign-in asks for a new one.
 *
 * **A header's value is never shown.** The api serves each as the mask (`HEADER_MASK`), and a recorded server loaded back into the form
 * carries the mask: sent back unchanged, it keeps the value the record holds.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { CutFrame, CutPress, CutTag, FRAMED_BOX, Pending, Plate, Reading, ReadingLines } from '@/components/look';
import { container } from '@/lib/meaning';
import { CHIP } from '../step/Reach';
import { ServerSignIn } from './ServerSignIn';
import { stateDrawn } from '../../lib/serverState';
import { HEADER_MASK, MCP_TRANSPORTS } from 'objects';
import {
  factoryServersQuery,
  recordServer,
  removeServer,
  type BuiltinServer,
  type FactoryServer,
  type McpServerWrite,
} from '../../lib/api/factories.ts';
import { Button as Kit, Skeleton } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/** What a person asks of a factory's record: one server recorded, or one taken off. */
type Change = { kind: 'record'; server: string; body: McpServerWrite } | { kind: 'remove'; server: string };

/** What a change did, said once it is done, and what a refusal of it is headed with. */
const SAID: Record<Change['kind'], { done: string; refused: string }> = {
  record: { done: 'Recorded: a run started from now on hands it to every step whose agent names it.', refused: 'Not recorded' },
  remove: { done: "Removed: a step naming it resolves the name against the checkout's .mcp.json instead.", refused: 'Not removed' },
};

/** One server's state as a chip: the harness's own word, in the one meaning it carries (`stateDrawn`). */
export function ServerState({ state }: { state: string | null }) {
  const { word, hue, title } = stateDrawn(state);
  return (
    <CutTag edge={hue === 'grey'}>
      <span data-server-state={word} title={title} className={`${CHIP} ${hue === 'grey' ? 'text-on-surface-variant' : container[hue]}`}>
        {word}
      </span>
    </CutTag>
  );
}

/**
 * One recorded server: its name, its state, its address, its headers, its sign-in where it signs in through an OAuth client
 * (`signIn`, `ServerSignIn`), and the press that takes it off the record, off while a change is out (`pending`) and drawing the kit's small
 * ProgressIndicator while its own removal is (`removing`). Exported for its stories, which draw a state a node test cannot judge.
 */
export function ServerRow({
  server,
  pending,
  removing = false,
  onRemove,
  signIn,
}: {
  server: FactoryServer;
  pending: boolean;
  removing?: boolean;
  onRemove: (name: string) => void;
  signIn?: ReactNode;
}) {
  const headers = Object.entries(server.headers ?? {});
  return (
    <li data-factory-server={server.name} aria-label={`MCP server ${server.name}`} className="flex flex-col gap-2 px-3 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{server.name}</span>
        <ServerState state={server.state} />
        <span className="font-mono text-body-small text-on-surface-variant">{server.type}</span>
        {server.tools !== undefined && (
          <span className="text-body-small text-on-surface-variant">{server.tools === 1 ? '1 tool' : `${server.tools} tools`}</span>
        )}
        <span className="ml-auto">
          <Kit
            variant="outlined"
            size="xsmall"
            icon={removing ? Pending : undefined}
            isDisabled={pending}
            onPress={() => onRemove(server.name)}
          >
            Remove
          </Kit>
        </span>
      </div>
      <p className="font-mono text-body-small break-all text-on-surface">{server.url}</p>
      {headers.length > 0 && (
        <p data-server-headers className="font-mono text-body-small break-all text-on-surface-variant">
          {headers.map(([k, v]) => `${k}: ${v}`).join('  ')}
        </p>
      )}
      {server.oauth && (
        <p data-server-oauth className="text-body-small text-on-surface-variant">
          Signs in as client <span className="font-mono break-all">{server.oauth.clientId}</span>
          {server.oauth.callbackPort !== undefined && <> on port {server.oauth.callbackPort}</>}.
        </p>
      )}
      {signIn}
      {server.error !== undefined && (
        <pre className="rounded bg-failure-container p-2 font-mono text-body-small leading-snug whitespace-pre-wrap break-words text-on-failure-container">
          {server.error}
        </pre>
      )}
    </li>
  );
}

/** The form's own fields, as a person fills them. */
type Draft = { name: string; url: string; transport: string; header: string; clientId: string; callbackPort: string };

const EMPTY: Draft = { name: '', url: '', transport: 'http', header: '', clientId: '', callbackPort: '' };

/**
 * `builtin` as a draft: the facts Nemia holds of it, so a person types neither its address nor its client id; or a recorded server's,
 * each header's value the mask it was read with, which sent back keeps the value stored.
 */
const draftOf = (builtin: BuiltinServer) => ({
  name: builtin.name,
  url: builtin.url,
  transport: builtin.type,
  header: Object.entries(builtin.headers ?? {})
    .map(([k, v]) => `${k}=${v}`)
    .join(', '),
  clientId: builtin.oauth?.clientId ?? '',
  callbackPort: builtin.oauth?.callbackPort === undefined ? '' : String(builtin.oauth.callbackPort),
});

/** How the form writes one field of its draft: the same handler for each, by the field's key. */
type Fills = { draft: Draft; set: (key: keyof Draft) => (e: { target: { value: string } }) => void };

/** The form's headers field: one `name=value` per header, and what a header changed after a sign-in costs. */
function HeaderField({ draft, set }: Fills) {
  return (
    <Field>
      <FieldLabel htmlFor="server-header">Headers</FieldLabel>
      <Input id="server-header" name="header" value={draft.header} onChange={set('header')} placeholder="X-MCP-Toolsets=actions,repos" />
      <FieldDescription data-server-header-note>
        One <code className="font-mono text-body-small">name=value</code> per header, separated by commas. A header changed after a sign-in
        asks for a new one: the state reads needs-auth again on the next read. A value shown as{' '}
        <code className="font-mono text-body-small">{HEADER_MASK}</code> is the one recorded, kept as it is when sent back unchanged.{' '}
        <code className="font-mono text-body-small">Authorization</code> is refused — nothing a person types enters the record, and a server
        signs in instead.
      </FieldDescription>
    </Field>
  );
}

/** The form's sign-in fields: the OAuth client the server signs in as, and the port its callback is registered on. No secret. */
function SignInFields({ draft, set }: Fills) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="server-client-id">OAuth client id</FieldLabel>
        <Input id="server-client-id" name="clientId" value={draft.clientId} onChange={set('clientId')} placeholder="Iv23li…" />
        <FieldDescription>
          For a server that signs in. No secret: a builtin server signs in with the secret built into Nemia, and the harness reads any
          other's from its own store.
        </FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="server-callback-port">Callback port</FieldLabel>
        <Input id="server-callback-port" name="callbackPort" value={draft.callbackPort} onChange={set('callbackPort')} placeholder="8791" />
        <FieldDescription>The port the OAuth app's callback is registered on.</FieldDescription>
      </Field>
    </>
  );
}

/** The transport `draft` names, `http` where none is typed; null for a word the api takes no server from. */
const transportOf = (draft: Draft) => {
  const typed = draft.transport.trim() || 'http';
  return MCP_TRANSPORTS.find((one) => one === typed) ?? null;
};

/** `name=value`, as a header field holds one, split at its first `=`; null for one with none. */
const headerOf = (one: string) => {
  const at = one.indexOf('=');
  return (at <= 0 ? null : [one.slice(0, at).trim(), one.slice(at + 1).trim()]) satisfies [string, string] | null;
};

/**
 * What `draft` records: its address, its transport (`transportOf`), each header as typed — a value the mask keeping the one stored — and
 * its OAuth client.
 */
const writeOf = (draft: Draft, type: McpServerWrite['type']) => {
  const headers = Object.fromEntries(
    draft.header
      .split(',')
      .map((one) => headerOf(one.trim()))
      .filter((one) => one !== null),
  );
  const port = Number(draft.callbackPort.trim());
  const clientId = draft.clientId.trim();
  return {
    url: draft.url.trim(),
    ...(type === undefined ? {} : { type }),
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(clientId ? { oauth: { clientId, ...(draft.callbackPort.trim() ? { callbackPort: port } : {}) } } : {}),
  };
};

/**
 * The form that records a remote server: its name, address, transport, headers and the facts of its OAuth client. Record is off while a
 * change is out (`pending`), and draws the kit's small ProgressIndicator while the record is (`recording`). Exported for its stories.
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
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const set = (key: keyof Draft) => (e: { target: { value: string } }) => setDraft((was) => ({ ...was, [key]: e.target.value }));
  const type = transportOf(draft);
  const send = () => {
    if (type !== null) onRecord(draft.name.trim(), writeOf(draft, type));
  };
  return (
    <form
      data-server-form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {builtin.length > 0 && (
        <div data-server-builtin className="flex flex-wrap items-center gap-2">
          <span className="text-body-medium text-on-surface-variant">Built into Nemia:</span>
          {builtin.map((one) => (
            <Button key={one.name} type="button" variant="outline" size="sm" onClick={() => setDraft(draftOf(one))}>
              {one.name}
            </Button>
          ))}
        </div>
      )}
      {recorded.length > 0 && (
        <div data-server-recorded className="flex flex-wrap items-center gap-2">
          <span className="text-body-medium text-on-surface-variant">Change one recorded:</span>
          {recorded.map((one) => (
            <Button key={one.name} type="button" variant="outline" size="sm" onClick={() => setDraft(draftOf(one))}>
              {one.name}
            </Button>
          ))}
        </div>
      )}
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="server-name">Name</FieldLabel>
          <Input id="server-name" name="name" value={draft.name} onChange={set('name')} placeholder="github" />
          <FieldDescription>
            The name an agent's <code className="font-mono text-body-small">mcp:</code> line asks for. Letters, digits, - and _.
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="server-url">Address</FieldLabel>
          <Input id="server-url" name="url" value={draft.url} onChange={set('url')} placeholder="https://api.githubcopilot.com/mcp/" />
          <FieldDescription>
            A factory records a remote server alone: a program to start belongs to the checkout's{' '}
            <code className="font-mono text-body-small">.mcp.json</code>.
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="server-transport">Transport</FieldLabel>
          <Input id="server-transport" name="transport" value={draft.transport} onChange={set('transport')} placeholder="http" />
          <FieldDescription data-server-transport-note className={type === null ? 'text-failure' : undefined}>
            http or sse. The harness loads no server from an address without one.
          </FieldDescription>
        </Field>
        <HeaderField draft={draft} set={set} />
        <SignInFields draft={draft} set={set} />
      </FieldGroup>
      <RecordPress recording={recording} held={pending || type === null || !draft.name.trim() || !draft.url.trim()} onPress={send} />
    </form>
  );
}

/** The form's Record: off while `held`, and drawing the kit's small ProgressIndicator while the record is out (`recording`). */
function RecordPress({ recording, held, onPress }: { recording: boolean; held: boolean; onPress: () => void }) {
  return (
    <CutPress pending={recording} isDisabled={held} onPress={onPress} className="self-start">
      Record
    </CutPress>
  );
}

/**
 * The record's rows in a cut frame, each with its sign-in where it signs in through an OAuth client, the one named `removing` being
 * removed; nothing for an empty record.
 */
function ServerList({
  factory,
  servers,
  pending,
  removing,
  onRemove,
}: {
  factory: string;
  servers: readonly FactoryServer[];
  pending: boolean;
  removing: string | undefined;
  onRemove: (name: string) => void;
}) {
  if (servers.length === 0) return null;
  return (
    <CutFrame className={FRAMED_BOX}>
      <ul className="divide-y divide-outline-variant">
        {servers.map((server) => (
          <ServerRow
            key={server.name}
            server={server}
            pending={pending}
            removing={server.name === removing}
            onRemove={onRemove}
            signIn={<ServerSignIn factory={factory} server={server.name} state={server.state} oauth={server.oauth !== undefined} />}
          />
        ))}
      </ul>
    </CutFrame>
  );
}

/**
 * A factory's MCP servers section. The record is listed in a cut frame under its plate, each server with its state; the form records a
 * remote one. A refusal is shown in the api's own words, the record as it was.
 */
export function FactoryServers({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const query = factoryServersQuery(name);
  const { data, error, isFetching, refetch } = useQuery(query);
  const change = useMutation({
    mutationFn: (asked: Change) =>
      asked.kind === 'record' ? recordServer(name, asked.server, asked.body) : removeServer(name, asked.server),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true }),
  });
  const ask = (asked: Change) => {
    change.reset();
    change.mutate(asked);
  };
  const said = change.variables ? SAID[change.variables.kind] : null;
  const servers = data?.servers ?? [];
  return (
    <section aria-label="MCP servers" data-factory-servers className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Plate count={servers.length} title="MCP servers" hue="alive" quiet={servers.length === 0} />
        <span className="ml-auto">
          <Kit variant="outlined" size="xsmall" isDisabled={isFetching} onPress={() => void refetch()}>
            Check again
          </Kit>
        </span>
      </div>
      <p data-servers-told className="text-body-medium text-on-surface-variant">
        Handed to every step of every run started in this factory whose agent names one, before the checkout's{' '}
        <code className="font-mono text-body-small">.mcp.json</code>. A step whose server needs a sign-in is not started until it has one.
        The state is read when this page opens and when you press Check again, never on the board's poll: reading one starts a short-lived
        harness session.
      </p>
      {data ? (
        <>
          <ServerList
            factory={name}
            servers={servers}
            pending={change.isPending}
            removing={change.isPending && change.variables.kind === 'remove' ? change.variables.server : undefined}
            onRemove={(server) => ask({ kind: 'remove', server })}
          />
          <ServerForm
            builtin={data.builtin}
            recorded={servers}
            pending={change.isPending}
            recording={change.isPending && change.variables.kind === 'record'}
            onRecord={(server, body) => ask({ kind: 'record', server, body })}
          />
        </>
      ) : error instanceof Error ? (
        <ReadTrouble what="the servers" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading the servers…">
          <CutFrame size={12}>
            <div className="flex flex-col divide-y divide-outline-variant px-4">
              {[0, 1].map((at) => (
                <div key={at} className="flex items-center gap-3 py-3">
                  <ReadingLines widths={['w-40', 'w-2/3']} className="flex-1 text-body-medium" />
                  <Skeleton shape="rectangle" className="h-6 w-20 rounded-none" />
                </div>
              ))}
            </div>
          </CutFrame>
        </Reading>
      )}
      {change.isSuccess && said && (
        <p data-servers-done className="text-body-medium text-on-surface-variant">
          {said.done}
        </p>
      )}
      {change.error && said && (
        <Alert variant="destructive" data-servers-refused>
          <AlertTitle>{said.refused}</AlertTitle>
          <AlertDescription className="break-words">
            {change.error instanceof Error ? change.error.message : String(change.error)}
          </AlertDescription>
        </Alert>
      )}
    </section>
  );
}
