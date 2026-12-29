/**
 * The *From your library* section of a factory's MCP page: a row for each MCP server of your library the factory has added, with its
 * state where it is not resolved and a Remove. Add a server opens the box that adds one. A remote server is read from the library; one
 * that runs on this machine is the factory's copy, and Update, where the library holds another, opens the box that replaces it.
 */
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AddServer, UpdateServer } from './AddServer';
import { ServerRuns, ServerStanding, ServerStart } from './ServerRuns';
import { ServerSignIn } from './ServerSignIn';
import { CutFrame, CutPress, PendingButton, ReadTrouble } from '@/components/look';
import { LOCAL_TRANSPORT } from 'objects';
import { Moving, MovingGroup, Reading, ReadingLines, Refusal } from 'ui/parts';
import { Body, Button, Label, Tag, Title } from 'ui/ds';
import { factoryServersQuery, type BuiltinServer, type FactoryServer } from '@/lib/api/factories';
import { libraryAddsQuery, removeFromFactory, type FactoryAdd } from '@/lib/api/storeLibrary';

/** How the tag of each state that is not resolved is drawn: only a missing one is a fault. */
const STATE_TAG = {
  missing: { variant: 'tonal', color: 'error' },
  shadowed: { variant: 'outlined', color: 'neutral' },
  behind: { variant: 'outlined', color: 'neutral' },
} as const;

/** What the library holds beside the factory's copy, in a few words: its version, another start at the same one, or that it has no copy. */
const libraryLine = (held: BuiltinServer | undefined, runs: BuiltinServer | undefined) => {
  if (runs === undefined) return 'Not used until updated';
  const version = held?.package?.version;
  return version === undefined || version === runs?.package?.version ? 'Changed in your library' : `${version} in your library`;
};

/** What an added server runs from and is started with, and one quiet line of what the library holds where the factory's copy is behind. */
function WhatRuns({ runs, held, behind }: { runs: BuiltinServer | undefined; held: BuiltinServer | undefined; behind: boolean }) {
  return (
    <>
      {runs !== undefined && <ServerRuns server={runs} quiet />}
      {runs !== undefined && <ServerStart server={runs} />}
      <MovingGroup>
        {behind && (
          <Moving key="line" moved="row" data-library-holds className="-mt-1">
            <Body size="small" colorRole="on-surface-variant" className="pt-1 break-words">
              {libraryLine(held, runs)}
            </Body>
          </Moving>
        )}
      </MovingGroup>
    </>
  );
}

/** The tag of an add that is not resolved, and Update where its copy is behind; both fade once it is updated, then `onGone` is called. */
function AddState({
  add,
  updates,
  pending,
  onUpdate,
  onGone,
}: {
  add: FactoryAdd;
  updates: boolean;
  pending: boolean;
  onUpdate: () => void;
  onGone: () => void;
}) {
  return (
    <MovingGroup onExited={onGone}>
      {add.state !== 'resolved' && (
        <Moving key={add.state} as="span" moved="card" className="inline-flex">
          <Tag {...STATE_TAG[add.state]} data-add-state={add.state}>
            {add.state}
          </Tag>
        </Moving>
      )}
      {add.state === 'behind' && updates && (
        <Moving key="update" as="span" moved="card" className="inline-flex">
          <Button
            variant="tonal"
            size="xsmall"
            aria-label={`Update ${add.item}`}
            data-server-update={add.item}
            isDisabled={pending}
            onPress={onUpdate}
          >
            Update
          </Button>
        </Moving>
      )}
    </MovingGroup>
  );
}

/**
 * One added server: its name, what it runs from and is started with, where it stands and its sign-in where it needs one, a tag where it
 * is not resolved, and Remove. It draws the server the factory is handed, else its copy, else the library's; a local one the library took
 * since the add, with no copy, is not drawn as one that runs, and its line says it is not used until updated.
 * Where the copy is behind, the library's version and Update; once updated they fade and the row closes the gap.
 * @param props.factory The factory's name.
 * @param props.add The factory's add.
 * @param props.listed The server as the factory lists it, with its state, or undefined where it is not read, or the factory's own is used.
 * @param props.held The server as the library holds it, or undefined where it holds none.
 * @param props.pending Whether any removal is out.
 * @param props.removing Whether this add's removal is out.
 * @param props.onUpdate Called to open the box that updates it.
 * @param props.onRemove Called to take the add off.
 */
function AddedServer({
  factory,
  add,
  listed,
  held,
  pending,
  removing,
  onUpdate,
  onRemove,
}: {
  factory: string;
  add: FactoryAdd;
  listed: FactoryServer | undefined;
  held: BuiltinServer | undefined;
  pending: boolean;
  removing: boolean;
  onUpdate: () => void;
  onRemove: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const behind = add.state === 'behind';
  const failure = (behind ? null : add.message) ?? listed?.install?.message ?? null;
  const keepFocus = () => {
    if (document.activeElement === document.body) row.current?.focus({ preventScroll: true });
  };
  return (
    <li data-library-server={add.item} className="flex min-w-0 flex-col gap-2 py-3">
      <div ref={row} tabIndex={-1} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 outline-none">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <Body size="large" component="span" className="font-medium break-words">
            {add.item}
          </Body>
          <WhatRuns runs={listed ?? add.server ?? (behind ? undefined : held)} held={held} behind={behind} />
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
        <AddState add={add} updates={held !== undefined} pending={pending} onUpdate={onUpdate} onGone={keepFocus} />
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
  const [updating, setUpdating] = useState<string | null>(null);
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
        <Title size="small" component="h2" className="m-0" title="Added from your library; the factory's own come first.">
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
      <UpdateServer factory={factory} item={updating} onClose={() => setUpdating(null)} />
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
                onUpdate={() => setUpdating(add.item)}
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
