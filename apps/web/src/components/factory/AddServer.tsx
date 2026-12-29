/**
 * The Add box of a factory's MCP page: an MCP server of your library added to the factory. A server the factory has added already, and
 * one the factory records itself under that name, which a step finds first, are not offered (`serverAddOfferOf`).
 *
 * `AddServerForm` is the form alone, drawn from its props, for its stories; `AddServer` reads the page's servers and the factory's adds,
 * writes the add, and puts the form in a dialog that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { CutFrame, CutPress, ReadTrouble } from '@/components/look';
import { RadioTile, RadioTileGroup, Reading, ReadingLines, Refusal } from 'ui/parts';
import { Body, Button, IconButton, Label, ModalDialog, Title } from 'ui/ds';
import { CUT_MODAL } from '@/lib/classes';
import { LOCAL_TRANSPORT, serverTarget } from 'objects';
import { ON_THIS_MACHINE } from './ServerRuns';
import { serverAddOfferOf } from '@/lib/serverAdd';
import { factoryServersQuery, type BuiltinServer } from '@/lib/api/factories';
import { addToFactory, libraryAddsQuery } from '@/lib/api/storeLibrary';

/** What a tile says a server runs from: its address, or its package, and that it runs here. */
const runsFrom = (server: BuiltinServer) =>
  server.type === LOCAL_TRANSPORT ? `${serverTarget(server)} · ${ON_THIS_MACHINE}` : serverTarget(server);

/**
 * The form: the servers offered, and Add, held until one is chosen and pending while the write is out. A refusal is shown in the api's
 * words under the buttons.
 * @param props.servers The library's servers the box offers (`serverAddOfferOf` answered `add`).
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the server's name.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddServerForm({
  servers,
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  servers: readonly BuiltinServer[];
  pending?: boolean;
  error?: Error | null;
  onAdd: (name: string) => void;
  onCancel: () => void;
}) {
  const [server, setServer] = useState<string | null>(null);
  return (
    <form
      data-add-server
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (server !== null && !pending) onAdd(server);
      }}
    >
      {servers.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant" data-add-server-none>
          Nothing to add
        </Body>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          <Label size="large" component="span" id="add-server-which">
            MCP server
          </Label>
          <RadioTileGroup aria-labelledby="add-server-which" value={server ?? ''} onChange={setServer} layout="column">
            {servers.map((one) => (
              <RadioTile key={one.name} value={one.name} title={one.name} description={runsFrom(one)} data-add-server-choice={one.name} />
            ))}
          </RadioTileGroup>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-server-press pending={pending} isDisabled={server === null}>
          Add
        </CutPress>
        <Button variant="outlined" data-add-server-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not added" />}
    </form>
  );
}

/**
 * The Add box in its dialog: offers each MCP server of your library the factory lacks, and writes the add. It reads the page's servers
 * (already read by the route's loader), and reads them once after an add, for the new row's state.
 * @param props.factory The factory's name.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddServer({ factory, isOpen, onClose }: { factory: string; isOpen: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const servers = useQuery({ ...factoryServersQuery(factory), enabled: isOpen });
  const adds = useQuery({ ...libraryAddsQuery(factory), enabled: isOpen });
  const add = useMutation({
    mutationFn: (name: string) => addToFactory(factory, { kind: 'McpServer', name }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-adds', factory] }),
        queryClient.invalidateQueries({ queryKey: ['library'] }),
        queryClient.invalidateQueries({ queryKey: factoryServersQuery(factory).queryKey, exact: true }),
      ]);
      onClose();
    },
  });
  const added = (adds.data ?? []).filter((one) => one.kind === 'McpServer').map((one) => one.item);
  const ownNames = (servers.data?.servers ?? []).map((one) => one.name);
  const offered = (servers.data?.builtin ?? []).filter((one) => serverAddOfferOf(one, added, ownNames).kind === 'add');
  const close = () => {
    add.reset();
    onClose();
  };
  const read = servers.error ?? adds.error;
  return (
    <ModalDialog isOpen={isOpen} onClose={close} title={`Add a server to ${factory}`} className={CUT_MODAL}>
      {isOpen && (
        <CutFrame size={24} className="w-[640px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                Add a server
              </Title>
              <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
            </div>
            {read instanceof Error ? (
              <ReadTrouble what="your library" error={read} className="text-on-surface-variant" />
            ) : servers.data === undefined || adds.data === undefined ? (
              <Reading label="Reading library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
              </Reading>
            ) : (
              <AddServerForm
                servers={offered}
                pending={add.isPending}
                error={add.error}
                onAdd={(name) => add.mutate(name)}
                onCancel={close}
              />
            )}
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}
