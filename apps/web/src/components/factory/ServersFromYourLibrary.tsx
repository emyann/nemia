/**
 * The *From your library* section of a factory's MCP page: a row for each MCP server of your library the factory has added, with its
 * state where it is not resolved and a Remove. Add a server opens the box that adds one. An add is a reference, never a copy.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AddServer } from './AddServer';
import { ServerRuns, ServerStanding, ServerStart } from './ServerRuns';
import { ServerSignIn } from './ServerSignIn';
import { CutFrame, CutPress, PendingButton, ReadTrouble } from '@/components/look';
import { LOCAL_TRANSPORT } from 'objects';
import { Reading, ReadingLines, Refusal } from 'ui/parts';
import { Body, Label, Tag, Title } from 'ui/ds';
import { factoryServersQuery, type BuiltinServer, type FactoryServer } from '@/lib/api/factories';
import { libraryAddsQuery, removeFromFactory, type FactoryAdd } from '@/lib/api/storeLibrary';

/**
 * One added server: its name, what it runs from and is started with where the library holds it, where it stands and its sign-in where
 * it needs one, a tag where it is not resolved, and Remove.
 * @param props.factory The factory's name.
 * @param props.add The factory's add.
 * @param props.listed The server as the factory lists it, with its state, or undefined where it is not read, or the factory's own is used.
 * @param props.held The server as the library holds it, or undefined where it holds none.
 * @param props.pending Whether any removal is out.
 * @param props.removing Whether this add's removal is out.
 * @param props.onRemove Called to take the add off.
 */
function AddedServer({
  factory,
  add,
  listed,
  held,
  pending,
  removing,
  onRemove,
}: {
  factory: string;
  add: FactoryAdd;
  listed: FactoryServer | undefined;
  held: BuiltinServer | undefined;
  pending: boolean;
  removing: boolean;
  onRemove: () => void;
}) {
  const failure = add.message ?? listed?.install?.message ?? null;
  return (
    <li data-library-server={add.item} className="flex min-w-0 flex-col gap-2 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <Body size="large" component="span" className="font-medium break-words">
            {add.item}
          </Body>
          {held !== undefined && <ServerRuns server={held} quiet />}
          {held !== undefined && <ServerStart server={held} />}
          {add.shadowedBy !== null && (
            <Body size="small" colorRole="on-surface-variant" className="break-words">
              The factory's own {add.shadowedBy} is used first.
            </Body>
          )}
          {failure !== null && (
            <Body size="small" colorRole="error" className="break-words">
              {failure}
            </Body>
          )}
        </div>
        {listed !== undefined && <ServerStanding server={listed} />}
        {add.state !== 'resolved' && (
          <Tag
            variant={add.state === 'missing' ? 'tonal' : 'outlined'}
            color={add.state === 'missing' ? 'error' : 'neutral'}
            data-add-state={add.state}
          >
            {add.state}
          </Tag>
        )}
        <PendingButton
          pending={removing}
          variant="outlined"
          size="xsmall"
          aria-label={`Remove ${add.item}`}
          data-server-remove={add.item}
          isDisabled={pending}
          onPress={onRemove}
        >
          Remove
        </PendingButton>
      </div>
      {listed !== undefined && listed.type !== LOCAL_TRANSPORT && (
        <ServerSignIn factory={factory} server={add.item} state={listed.state} oauth={listed.oauth !== undefined} />
      )}
    </li>
  );
}

/**
 * The section: its head with the count and Add a server, then a row for each add.
 * @param props.factory The factory's name.
 */
export function ServersFromYourLibrary({ factory }: { factory: string }) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const adds = useQuery(libraryAddsQuery(factory));
  const servers = useQuery(factoryServersQuery(factory));
  const remove = useMutation({
    mutationFn: (name: string) => removeFromFactory(factory, { kind: 'McpServer', name }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-adds', factory] }),
        queryClient.invalidateQueries({ queryKey: ['library'] }),
      ]);
    },
  });
  const mine = (adds.data ?? []).filter((one) => one.kind === 'McpServer');
  return (
    <section aria-label="Library" data-factory-library-servers className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Title size="small" component="h2" className="m-0" title="Linked from your library; the factory's own come first.">
          Library
        </Title>
        {adds.data !== undefined && (
          <Label size="medium" component="span" colorRole="on-surface-variant">
            {mine.length}
          </Label>
        )}
        <CutPress data-add-server-open onPress={() => setAdding(true)} className="ml-auto">
          Add a server
        </CutPress>
      </div>
      <AddServer factory={factory} isOpen={adding} onClose={() => setAdding(false)} />
      {adds.data === undefined ? (
        adds.error instanceof Error ? (
          <ReadTrouble what="the servers you added" error={adds.error} className="text-on-surface-variant" />
        ) : (
          <Reading label="Reading servers…">
            <ReadingLines widths={['w-48', 'w-40', 'w-56']} className="gap-2" />
          </Reading>
        )
      ) : mine.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant" data-server-add-none>
          No servers
        </Body>
      ) : (
        <CutFrame size={12}>
          <ul className="flex flex-col divide-y divide-outline-variant px-4">
            {mine.map((add) => (
              <AddedServer
                key={add.name}
                factory={factory}
                add={add}
                listed={servers.data?.added.find((one) => one.name === add.item)}
                held={servers.data?.builtin.find((one) => one.name === add.item)}
                pending={remove.isPending}
                removing={remove.isPending && remove.variables === add.item}
                onRemove={() => remove.mutate(add.item)}
              />
            ))}
          </ul>
        </CutFrame>
      )}
      {remove.error instanceof Error && <Refusal error={remove.error} not="Not removed" />}
    </section>
  );
}
