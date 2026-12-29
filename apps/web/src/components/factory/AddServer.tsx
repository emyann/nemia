/**
 * The Add box of a factory's MCP page: an MCP server of your library added to the factory. A server the factory has added already, and
 * one the factory records itself under that name, which a step finds first, are not offered (`serverAddOfferOf`). An add
 * is written at once, with no proposal, so each tile says all its server is started with.
 *
 * `UpdateServer` is the same box on one server the library holds otherwise than the factory's copy: what runs now, and all that would run
 * instead, read before anything is written.
 *
 * `AddServerForm` and `UpdateServerForm` are the forms alone, drawn from their props, for their stories; `AddServer` and `UpdateServer`
 * read the page's servers and the factory's adds, write the add, and put the form in a dialog that scrolls inside itself when the window
 * is short or narrow.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { CutFrame, CutPress, ReadTrouble } from '@/components/look';
import { RadioTile, RadioTileGroup, Reading, ReadingLines, Refusal } from 'ui/parts';
import { Body, Button, IconButton, Label, ModalDialog, Title } from 'ui/ds';
import { CUT_MODAL } from '@/lib/classes';
import { ServerInTile } from './ServerRuns';
import { serverAddOfferOf } from '@/lib/serverAdd';
import { factoryServersQuery, type BuiltinServer } from '@/lib/api/factories';
import { addServerToFactory, libraryAddsQuery } from '@/lib/api/storeLibrary';

/**
 * The form: the servers offered, and Add, held until one is chosen and pending while the write is out. A refusal is shown in the api's
 * words under the buttons.
 * @param props.servers The library's servers the box offers (`serverAddOfferOf` answered `add`).
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the server as its tile draws it.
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
  onAdd: (server: BuiltinServer) => void;
  onCancel: () => void;
}) {
  const [server, setServer] = useState<string | null>(null);
  const chosen = servers.find((one) => one.name === server);
  return (
    <form
      data-add-server
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen !== undefined && !pending) onAdd(chosen);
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
              <RadioTile
                key={one.name}
                value={one.name}
                title={one.name}
                description={<ServerInTile server={one} />}
                data-add-server-choice={one.name}
              />
            ))}
          </RadioTileGroup>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-server-press pending={pending} isDisabled={chosen === undefined}>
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
 * The Add box as an update: what the factory runs now above all the library's server is started with, each line one of them lacks marked,
 * and Update, pending while the write is out. A refusal is shown in the api's words under the buttons.
 * @param props.server The server as the library holds it, which Update sends.
 * @param props.was The factory's copy, which it replaces; undefined where the factory runs none of it yet.
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last update, or null.
 * @param props.onUpdate Called with the server as the box draws it.
 * @param props.onCancel Called where the person closes the box.
 */
export function UpdateServerForm({
  server,
  was,
  pending = false,
  error = null,
  onUpdate,
  onCancel,
}: {
  server: BuiltinServer;
  was?: BuiltinServer | undefined;
  pending?: boolean;
  error?: Error | null;
  onUpdate: (server: BuiltinServer) => void;
  onCancel: () => void;
}) {
  const sides = [
    { word: 'Now', one: was, against: { server, change: 'removed' } },
    { word: 'Update to', one: server, against: was === undefined ? undefined : ({ server: was, change: 'added' } as const) },
  ] as const;
  return (
    <form
      data-update-server={server.name}
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) onUpdate(server);
      }}
    >
      {sides.map(({ word, one, against }) => (
        <section key={word} aria-label={word} className="flex min-w-0 flex-col gap-1">
          <Label size="large" component="h3" className="m-0">
            {word}
          </Label>
          <Body size="small" component="div" className="min-w-0 break-words">
            {one === undefined ? 'Not used' : <ServerInTile server={one} against={against} />}
          </Body>
        </section>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-update-server-press pending={pending}>
          Update
        </CutPress>
        <Button variant="outlined" data-update-server-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not updated" />}
    </form>
  );
}

/**
 * What both boxes read and write: the page's servers, the factory's adds, and the add itself. A written add closes the box before the page
 * is read again, so it shrinks into the press that opened it while that is still there. A refused one reads the page again too, since the
 * library may hold something else than the box drew.
 */
function useServerAdd(factory: string, isOpen: boolean, onClose: () => void) {
  const queryClient = useQueryClient();
  const servers = useQuery({ ...factoryServersQuery(factory), enabled: isOpen });
  const adds = useQuery({ ...libraryAddsQuery(factory), enabled: isOpen });
  const readAgain = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['library-adds', factory] }),
      queryClient.invalidateQueries({ queryKey: ['library'] }),
      queryClient.invalidateQueries({ queryKey: factoryServersQuery(factory).queryKey, exact: true }),
    ]);
  const add = useMutation({
    mutationFn: (server: BuiltinServer) => addServerToFactory(factory, server),
    onSuccess: () => {
      onClose();
      return readAgain();
    },
    onError: readAgain,
  });
  const close = () => {
    add.reset();
    onClose();
  };
  return { servers, adds, add, close, trouble: servers.error ?? adds.error };
}

/** The dialog both boxes are drawn in: its title and Close, then the form, or what the read of the library came to. */
function ServerBox({
  title,
  isOpen,
  trouble,
  onClose,
  children,
}: {
  title: string;
  isOpen: boolean;
  trouble: Error | null;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title={title} className={CUT_MODAL}>
      <CutFrame size={24} className="w-[640px] max-w-full">
        <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-center justify-between gap-4">
            <Title size="medium" component="h2" className="m-0 min-w-0 break-words">
              {title}
            </Title>
            <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />
          </div>
          {trouble instanceof Error ? (
            <ReadTrouble what="your library" error={trouble} className="text-on-surface-variant" />
          ) : (
            children || (
              <Reading label="Reading library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
              </Reading>
            )
          )}
        </div>
      </CutFrame>
    </ModalDialog>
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
  const { servers, adds, add, close, trouble } = useServerAdd(factory, isOpen, onClose);
  const added = (adds.data ?? []).filter((one) => one.kind === 'McpServer').map((one) => one.item);
  const ownNames = (servers.data?.servers ?? []).map((one) => one.name);
  const offered = (servers.data?.builtin ?? []).filter((one) => serverAddOfferOf(one, added, ownNames).kind === 'add');
  return (
    <ServerBox title="Add a server" isOpen={isOpen} trouble={trouble} onClose={close}>
      {servers.data !== undefined && adds.data !== undefined && (
        <AddServerForm
          servers={offered}
          pending={add.isPending}
          error={add.error}
          onAdd={(server) => add.mutate(server)}
          onCancel={close}
        />
      )}
    </ServerBox>
  );
}

/**
 * The Add box on one server the factory's copy is behind: writes the add again with the server it draws, so the factory runs that one. It
 * says so where the factory runs none of it yet, and where the library holds it no more. It keeps drawing that server as it closes, so the
 * box has what shrinks back into its press.
 * @param props.factory The factory's name.
 * @param props.item The server's name, or null while the box is closed.
 * @param props.onClose Called to close it, after an update too.
 */
export function UpdateServer({ factory, item, onClose }: { factory: string; item: string | null; onClose: () => void }) {
  const { servers, adds, add, close, trouble } = useServerAdd(factory, item !== null, onClose);
  const [drawn, setDrawn] = useState(item);
  if (item !== null && item !== drawn) setDrawn(item);
  const read = servers.data !== undefined && adds.data !== undefined;
  const server = servers.data?.builtin.find((one) => one.name === drawn);
  const was = adds.data?.find((one) => one.kind === 'McpServer' && one.item === drawn)?.server;
  return (
    <ServerBox title={`Update ${drawn ?? ''}`} isOpen={item !== null} trouble={trouble} onClose={close}>
      {read &&
        (server === undefined ? (
          <Body size="medium" component="p" className="m-0">
            Not in your library
          </Body>
        ) : (
          <UpdateServerForm
            server={server}
            was={was}
            pending={add.isPending}
            error={add.error}
            onUpdate={(shown) => add.mutate(shown)}
            onCancel={close}
          />
        ))}
    </ServerBox>
  );
}
