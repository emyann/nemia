/**
 * A factory's own MCP servers, on its MCP page: each server the factory records, with the state its harness reports now or where the
 * install of a local one stands, and the form that records one (`ServerForm`). A server is removed from its row.
 *
 * **The state is read on load and on a press, never on the board's poll.** Reading one spawns a short-lived harness session, so the
 * query is unpolled (`factoryServersQuery`), "Check again" is how a chip is refreshed, and a sign-in or sign-out that completes
 * reads it once (`ServerSignIn`): a chip may be a few minutes old, and says so.
 * A state that could not be read is drawn as unread, in rest — an absence read off a failed look is not an absence — never as a
 * server that needs a sign-in. A local server signs in to nothing.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CutFrame, PendingButton, PendingLine, Plate, ReadTrouble } from '@/components/look';
import { ServerForm } from './ServerForm';
import { ServerRuns, ServerStanding, ServerStart } from './ServerRuns';
import { SideScroll } from 'ui/parts';
import { ServerSignIn } from './ServerSignIn';
import { LOCAL_TRANSPORT } from 'objects';
import { Button } from 'ui/ds';
import { awaitedBy, secretsQuery } from '@/lib/api/secrets';
import { envLines } from '@/lib/serverDraft';
import { AwaitedTag } from './SecretsCard';
import { NEW_KEY, SetSecret } from './SetSecret';
import { factoryServersQuery, recordServer, removeServer, type FactoryServer, type McpServerWrite } from '../../lib/api/factories.ts';

/** A key of a Secret, by both names. */
type KeyNamed = { readonly name: string; readonly key: string };

/** What a person asks of a factory's record: one server recorded, or one taken off. */
type Change = { kind: 'record'; server: string; body: McpServerWrite } | { kind: 'remove'; server: string };

/** What a change did, said once it is done. */
const DONE: Record<Change['kind'], string> = { record: 'Recorded. New runs use it.', remove: 'Removed.' };

/**
 * One recorded server: its name, its state, what it runs from and how it is started, its headers, its sign-in where it signs in
 * through an OAuth client (`signIn`, `ServerSignIn`), the keys of a Secret it awaits,
 * each with the press that sets it (`awaits`, `onSet`), and the press that takes it off the record, off while a change is
 * out (`pending`) and waiting while its own removal is (`removing`). Exported for its stories, which draw a state a node test cannot judge.
 */
export function ServerRow({
  server,
  pending,
  removing = false,
  onRemove,
  signIn,
  awaits = [],
  onSet = () => {},
}: {
  server: FactoryServer;
  pending: boolean;
  removing?: boolean;
  onRemove: (name: string) => void;
  signIn?: ReactNode;
  awaits?: readonly KeyNamed[];
  onSet?: (asked: KeyNamed) => void;
}) {
  const headers = envLines(server.headers, ': ');
  const local = server.type === LOCAL_TRANSPORT;
  const error = server.install?.message ?? server.error;
  return (
    <li data-factory-server={server.name} aria-label={`MCP server ${server.name}`} className="flex flex-col gap-2 px-3 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{server.name}</span>
        <ServerStanding server={server} />
        {!local && <span className="font-mono text-body-small text-on-surface-variant">{server.type}</span>}
        {server.tools !== undefined && (
          <span className="text-body-small text-on-surface-variant">{server.tools === 1 ? '1 tool' : `${server.tools} tools`}</span>
        )}
        <span className="ml-auto">
          <PendingButton pending={removing} variant="outlined" size="xsmall" isDisabled={pending} onPress={() => onRemove(server.name)}>
            Remove
          </PendingButton>
        </span>
      </div>
      <ServerRuns server={server} />
      <ServerStart server={server} />
      {awaits.map((asked) => (
        <div key={`${asked.name}/${asked.key}`} data-server-awaits className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <AwaitedTag />
          <span className="min-w-0 font-mono text-body-small break-all">
            {asked.name}/{asked.key}
          </span>
          <Button variant="outlined" size="xsmall" aria-label={`Set ${asked.name}/${asked.key}`} onPress={() => onSet(asked)}>
            Set
          </Button>
        </div>
      ))}
      {headers.length > 0 && (
        <p data-server-headers className="font-mono text-body-small break-all text-on-surface-variant">
          {headers.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
      )}
      {server.oauth && (
        <p data-server-oauth className="text-body-small text-on-surface-variant">
          Signs in as client <span className="font-mono break-all">{server.oauth.clientId}</span>
          {server.oauth.callbackPort !== undefined && <> on port {server.oauth.callbackPort}</>}.
        </p>
      )}
      {signIn}
      {error !== undefined && (
        <pre className="bg-failure-container p-2 font-mono text-body-small leading-snug whitespace-pre-wrap break-words text-on-failure-container">
          {error}
        </pre>
      )}
    </li>
  );
}

/**
 * The record's rows in a cut frame, each with its sign-in where it signs in through an OAuth client, the one named `removing` being
 * removed, and the dialog that sets a key one awaits; nothing for an empty record.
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
  const { data: secrets = [] } = useQuery(secretsQuery(factory));
  const [setting, setSetting] = useState({ asked: NEW_KEY, isOpen: false });
  if (servers.length === 0) return null;
  return (
    <CutFrame>
      <SideScroll label="Servers" cut={28}>
        <ul className="divide-y divide-outline-variant">
          {servers.map((server) => (
            <ServerRow
              key={server.name}
              server={server}
              pending={pending}
              removing={server.name === removing}
              onRemove={onRemove}
              awaits={awaitedBy(secrets, server.name)}
              onSet={(asked) => setSetting({ asked: { ...asked, replaces: false }, isOpen: true })}
              signIn={
                server.type !== LOCAL_TRANSPORT && (
                  <ServerSignIn factory={factory} server={server.name} state={server.state} oauth={server.oauth !== undefined} />
                )
              }
            />
          ))}
        </ul>
      </SideScroll>
      <SetSecret factory={factory} {...setting} onClose={() => setSetting((was) => ({ ...was, isOpen: false }))} />
    </CutFrame>
  );
}

/**
 * A factory's MCP servers section. The record is listed in a cut frame under its plate, each server with its state; the form records
 * one. A refusal is shown in the api's own words, the record as it was: of a server to record in the form, of a removal under it.
 */
export function FactoryServers({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const query = factoryServersQuery(name);
  const { data, error, isFetching, refetch } = useQuery(query);
  const change = useMutation({
    mutationFn: (asked: Change) =>
      asked.kind === 'record' ? recordServer(name, asked.server, asked.body) : removeServer(name, asked.server),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true }),
        queryClient.invalidateQueries({ queryKey: secretsQuery(name).queryKey }),
      ]),
  });
  const check = useMutation({ mutationFn: () => refetch() });
  const ask = (asked: Change) => {
    change.reset();
    change.mutate(asked);
  };
  const asked = change.variables?.kind;
  const servers = data?.servers ?? [];
  return (
    <section aria-label="MCP servers" data-factory-servers className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Plate count={data?.servers.length} title="MCP servers" hue="alive" quiet={servers.length === 0} />
        <span className="ml-auto" title="Checking starts a short harness session.">
          <PendingButton
            variant="outlined"
            size="xsmall"
            pending={check.isPending}
            isDisabled={isFetching || change.isPending}
            onPress={() => check.mutate()}
          >
            Check again
          </PendingButton>
        </span>
      </div>
      <p data-servers-told className="text-body-medium text-on-surface-variant">
        Steps wait until these are signed in and installed.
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
            error={asked === 'record' ? change.error : null}
            onRecord={(server, body) => ask({ kind: 'record', server, body })}
          />
        </>
      ) : error instanceof Error ? (
        <ReadTrouble what="the servers" error={error} className="text-on-surface-variant" />
      ) : (
        <PendingLine>Reading servers…</PendingLine>
      )}
      {change.isSuccess && (
        <p data-servers-done className="text-body-medium text-on-surface-variant">
          {DONE[change.variables.kind]}
        </p>
      )}
      {change.error && asked === 'remove' && (
        <Alert variant="destructive" data-servers-refused>
          <AlertTitle>Not removed</AlertTitle>
          <AlertDescription className="break-words">{change.error.message}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
