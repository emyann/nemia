/**
 * The *From your library* section of a factory's MCP page: a row for each MCP server of your library the factory has added, with its
 * state where it is not resolved and a Remove. Add an MCP server opens the box that adds one. An add is a reference, never a copy.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AddServer } from './AddServer';
import { ServerState } from './FactoryServers';
import { ServerSignIn } from './ServerSignIn';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body, Button, Label, Tag, Title } from '@/components/ui/ds';
import { factoryServersQuery, type FactoryServer } from '@/lib/api/factories';
import { libraryAddsQuery, removeFromFactory, type FactoryAdd } from '@/lib/api/storeLibrary';

/**
 * One added server: its name, its address from the library where the library holds it, the state its harness reports and its sign-in
 * where it needs one, a tag where it is not resolved, and Remove.
 * @param props.factory The factory's name.
 * @param props.add The factory's add.
 * @param props.listed The server as the factory lists it, with its state, or undefined where it is not read, or the factory's own is used.
 * @param props.url The library's address for the server, or undefined where the library holds none.
 * @param props.pending Whether any removal is out.
 * @param props.removing Whether this add's removal is out.
 * @param props.onRemove Called to take the add off.
 */
function AddedServer({
  factory,
  add,
  listed,
  url,
  pending,
  removing,
  onRemove,
}: {
  factory: string;
  add: FactoryAdd;
  listed: FactoryServer | undefined;
  url: string | undefined;
  pending: boolean;
  removing: boolean;
  onRemove: () => void;
}) {
  return (
    <li data-library-server={add.item} className="flex min-w-0 flex-col gap-2 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <Body size="large" component="span" className="font-medium break-words">
            {add.item}
          </Body>
          {url !== undefined && (
            <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono break-all">
              {url}
            </Body>
          )}
          {add.shadowedBy !== null && (
            <Body size="small" colorRole="on-surface-variant" className="break-words">
              The factory's own {add.shadowedBy} is used first.
            </Body>
          )}
          {add.message !== null && (
            <Body size="small" colorRole="error" className="break-words">
              {add.message}
            </Body>
          )}
        </div>
        {listed !== undefined && <ServerState state={listed.state} />}
        {add.state !== 'resolved' && (
          <Tag
            variant={add.state === 'missing' ? 'tonal' : 'outlined'}
            color={add.state === 'missing' ? 'error' : 'neutral'}
            data-add-state={add.state}
          >
            {add.state}
          </Tag>
        )}
        <Button
          variant="outlined"
          size="xsmall"
          aria-label={`Remove ${add.item}`}
          data-server-remove={add.item}
          isPending={removing}
          isDisabled={pending}
          onPress={onRemove}
        >
          Remove
        </Button>
      </div>
      {listed !== undefined && <ServerSignIn factory={factory} server={add.item} state={listed.state} oauth={listed.oauth !== undefined} />}
    </li>
  );
}

/**
 * The section: its head with the count and Add an MCP server, a line saying what an add is, then a row for each add.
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
    <section aria-label="From your library" data-factory-library-servers className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Title size="small" component="h2" className="m-0">
          From your library
        </Title>
        {adds.data !== undefined && (
          <Label size="medium" component="span" colorRole="on-surface-variant">
            {mine.length}
          </Label>
        )}
        <CutPress data-add-server-open onPress={() => setAdding(true)} className="ml-auto">
          Add an MCP server
        </CutPress>
      </div>
      <AddServer factory={factory} isOpen={adding} onClose={() => setAdding(false)} />
      <Body size="medium" colorRole="on-surface-variant">
        Servers of your library this factory uses by reference: an edit in your library reaches every factory that adds it. A server the
        factory records itself, above, is used first.
      </Body>
      {adds.data === undefined ? (
        adds.error instanceof Error ? (
          <ReadTrouble what="the servers you added" error={adds.error} className="text-on-surface-variant" />
        ) : (
          <Reading label="Reading the servers you added…">
            <ReadingLines widths={['w-48', 'w-40', 'w-56']} className="gap-2" />
          </Reading>
        )
      ) : mine.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant" data-server-add-none>
          Nothing added from your library yet. Add an MCP server picks one.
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
                url={servers.data?.builtin.find((one) => one.name === add.item)?.url}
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
