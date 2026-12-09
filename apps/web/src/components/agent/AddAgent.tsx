/**
 * The Add box of a factory's Agents page: an agent of your library added to the factory. An agent the factory has added already, one
 * whose file does not read, and one the factory has an agent of its own of that name, are not offered (`agentAddOfferOf`). An agent
 * reaches only the steps that name it, so the box asks nothing but which agent.
 *
 * `AddAgentForm` is the form alone, drawn from its props, for its stories; `AddAgent` reads the library, writes the add, and puts the
 * form in a dialog that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, RadioTile, RadioTileGroup, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body, Button, IconButton, Label, ModalDialog, Title } from '@/components/ui/ds';
import { CUT_MODAL } from '@/lib/classes';
import { agentAddOfferOf } from '@/lib/agents';
import { agentsQuery, factoryAgentsQuery, type LibraryAgent } from '@/lib/api/agents';
import { addToFactory, libraryAddsQuery } from '@/lib/api/storeLibrary';

/** The agent's own line under its name: what it is for, or the job it holds. */
const sayOf = (agent: Pick<LibraryAgent, 'description' | 'role'>) => agent.description ?? agent.role ?? undefined;

/**
 * The form: the agents offered, and Add, held until one is chosen and pending while the write is out. A refusal is shown in the api's
 * words under the buttons.
 * @param props.agents The library's agents the box offers (`agentAddOfferOf` answered `add`).
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the agent's name.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddAgentForm({
  agents,
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  agents: readonly Pick<LibraryAgent, 'name' | 'description' | 'role'>[];
  pending?: boolean;
  error?: Error | null;
  onAdd: (name: string) => void;
  onCancel: () => void;
}) {
  const [agent, setAgent] = useState<string | null>(null);
  return (
    <form
      data-add-agent
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (agent !== null && !pending) onAdd(agent);
      }}
    >
      {agents.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant" data-add-agent-none>
          Every agent of your library is in this factory already.
        </Body>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          <Label size="large" component="span" id="add-agent-which">
            Agent
          </Label>
          <RadioTileGroup aria-labelledby="add-agent-which" value={agent ?? ''} onChange={setAgent} layout="column">
            {agents.map((one) => (
              <RadioTile key={one.name} value={one.name} title={one.name} description={sayOf(one)} data-add-agent-choice={one.name} />
            ))}
          </RadioTileGroup>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-agent-press pending={pending} isDisabled={agent === null}>
          Add
        </CutPress>
        <Button variant="outlined" data-add-agent-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not added" />}
    </form>
  );
}

/**
 * The Add box in its dialog: reads your library's agents, the factory's adds and its own agents, offers each agent the factory lacks,
 * and writes the add.
 * @param props.factory The factory's name.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddAgent({ factory, isOpen, onClose }: { factory: string; isOpen: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const library = useQuery({ ...agentsQuery, enabled: isOpen });
  const adds = useQuery({ ...libraryAddsQuery(factory), enabled: isOpen });
  const own = useQuery({ ...factoryAgentsQuery(factory), enabled: isOpen });
  const add = useMutation({
    mutationFn: (name: string) => addToFactory(factory, { kind: 'Agent', name }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-adds', factory] }),
        queryClient.invalidateQueries({ queryKey: ['agents'] }),
        queryClient.invalidateQueries({ queryKey: ['library'] }),
      ]);
      onClose();
    },
  });
  const added = (adds.data ?? []).filter((one) => one.kind === 'Agent').map((one) => one.item);
  const ownNames = (own.data ?? []).map((one) => one.name);
  const offered = (library.data ?? []).filter((one) => agentAddOfferOf(one, added, ownNames).kind === 'add');
  const close = () => {
    add.reset();
    onClose();
  };
  const read = library.error ?? adds.error ?? own.error;
  return (
    <ModalDialog isOpen={isOpen} onClose={close} title={`Add an agent to ${factory}`} className={CUT_MODAL}>
      {isOpen && (
        <CutFrame size={24} className="w-[640px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                Add an agent
              </Title>
              <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
            </div>
            {read instanceof Error ? (
              <ReadTrouble what="your library" error={read} className="text-on-surface-variant" />
            ) : library.data === undefined || adds.data === undefined || own.data === undefined ? (
              <Reading label="Reading your library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
              </Reading>
            ) : (
              <AddAgentForm
                agents={offered}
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
