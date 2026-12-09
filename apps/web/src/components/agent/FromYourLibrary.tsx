/**
 * The *From your library* section of a factory's Agents page: a card for each agent the factory has added, with Remove, or the line that
 * says a step of the factory runs it (`agentRemoveOf`); an add the library no longer holds is a row with the api's words and Remove, its
 * fix. Add an agent opens the box that adds one.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AddAgent } from './AddAgent';
import { AgentCard } from './AgentCard';
import { Refusal } from '@/components/gate/Ask';
import { CutPress, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body, Button, Label, Tag, Title } from '@/components/ui/ds';
import { agentRemoveOf } from '@/lib/agents';
import type { LibraryAgent } from '@/lib/api/agents';
import { libraryAddsQuery, removeFromFactory, type FactoryAdd } from '@/lib/api/storeLibrary';
import { matches } from '@/lib/listFilter';

/** The read of a factory's adds: what is read, or why it is not. */
type AddsRead = { data: readonly FactoryAdd[] | undefined; error: Error | null };

/**
 * The agent adds of the factory `factory` that a filter keeps, and whether the section is drawn: always where nothing is typed, and where
 * something is typed, when it keeps an add.
 * @param factory The factory's name, or undefined on the store's own page, which reads none.
 * @param agents Your library's agents, which an add is matched to by name.
 * @param text The filter's text.
 * @param kept Whether the filter keeps a library agent.
 */
export function useFactoryAgentAdds(
  factory: string | undefined,
  agents: readonly LibraryAgent[],
  text: string,
  kept: (agent: LibraryAgent) => boolean,
) {
  const read = useQuery({ ...libraryAddsQuery(factory ?? ''), enabled: factory !== undefined });
  const all = (read.data ?? []).filter((one) => one.kind === 'Agent');
  const filtering = text.trim() !== '';
  const keeps = (add: FactoryAdd) => {
    const row = agents.find((one) => one.name === add.item);
    return row === undefined ? matches(text, add.item) : kept(row);
  };
  const shown = all.filter((add) => !filtering || keeps(add));
  return { read, kept: shown, shown: factory !== undefined && (!filtering || shown.length > 0) };
}

/** The Remove of an added agent, pending while it is taken off. */
function RemoveAdd({ add, pending, removing, onRemove }: { add: FactoryAdd; pending: boolean; removing: boolean; onRemove: () => void }) {
  return (
    <Button
      variant="outlined"
      size="xsmall"
      aria-label={`Remove ${add.item}`}
      data-agent-remove={add.item}
      isPending={removing}
      isDisabled={pending}
      onPress={onRemove}
    >
      Remove
    </Button>
  );
}

/** An add the library no longer holds: its name, the `missing` tag, the api's words and the Remove that fixes it. */
function MissingAdd({ add, remove }: { add: FactoryAdd; remove: React.ReactNode }) {
  return (
    <div
      data-agent-add-missing={add.item}
      className="flex h-full min-w-0 flex-col gap-2 bg-surface-container-low p-4 ring-1 ring-on-surface/10"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Body size="large" component="span" className="min-w-0 font-medium break-words">
          {add.item}
        </Body>
        <Tag variant="tonal" color="error" data-add-state={add.state}>
          {add.state}
        </Tag>
      </div>
      {add.message !== null && (
        <Body size="small" colorRole="error" className="break-words">
          {add.message}
        </Body>
      )}
      <div>{remove}</div>
    </div>
  );
}

/** An added agent's card, its foot a tag where the add is not resolved, then Remove or the line that says a step runs it. */
function AddedCard({ add, agent, factory, remove }: { add: FactoryAdd; agent: LibraryAgent; factory: string; remove: React.ReactNode }) {
  const kind = agentRemoveOf({ state: add.state, runs: agent.factories.includes(factory) }).kind;
  return (
    <AgentCard
      agent={agent}
      place={{ factory }}
      foot={
        <>
          {add.state !== 'resolved' && (
            <Tag variant="outlined" color="neutral" data-add-state={add.state}>
              {add.state}
            </Tag>
          )}
          {kind === 'remove' ? (
            remove
          ) : (
            <Body size="small" colorRole="on-surface-variant" data-agent-kept>
              In use while a step of this factory runs it.
            </Body>
          )}
        </>
      }
    />
  );
}

/**
 * What the section says where its adds are not drawn: the reading, the failure to read, or that nothing is added yet.
 * @param props.state The read of the factory's adds.
 */
function Told({ state }: { state: AddsRead }) {
  if (state.data === undefined && state.error instanceof Error) {
    return <ReadTrouble what="the agents you added" error={state.error} className="text-on-surface-variant" />;
  }
  if (state.data === undefined) {
    return (
      <Reading label="Reading the agents you added…">
        <ReadingLines widths={['w-48', 'w-40', 'w-56']} className="gap-2" />
      </Reading>
    );
  }
  return (
    <Body size="medium" colorRole="on-surface-variant" data-agent-none>
      Nothing added from your library yet. Add an agent picks one.
    </Body>
  );
}

/**
 * The section: its head with the count and Add an agent, then a card or a row for each add.
 * @param props.factory The factory's name.
 * @param props.agents Your library's agents, which an add is matched to by name.
 * @param props.adds The factory's agent adds this section draws.
 * @param props.state The read of the factory's adds, for its reading and failure.
 */
export function FromYourLibrary({
  factory,
  agents,
  adds,
  state,
}: {
  factory: string;
  agents: readonly LibraryAgent[];
  adds: readonly FactoryAdd[];
  state: AddsRead;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const remove = useMutation({
    mutationFn: (name: string) => removeFromFactory(factory, { kind: 'Agent', name }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['library-adds', factory] }),
        queryClient.invalidateQueries({ queryKey: ['agents'] }),
        queryClient.invalidateQueries({ queryKey: ['library'] }),
      ]);
    },
  });
  const removeOf = (add: FactoryAdd) => (
    <RemoveAdd
      add={add}
      pending={remove.isPending}
      removing={remove.isPending && remove.variables === add.item}
      onRemove={() => remove.mutate(add.item)}
    />
  );
  return (
    <section aria-label="From your library" data-factory-library-agents className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Title size="small" component="h2" className="m-0">
          From your library
        </Title>
        <Label size="medium" component="span" colorRole="on-surface-variant">
          {adds.length}
        </Label>
        <CutPress data-add-agent-open onPress={() => setAdding(true)} className="ml-auto">
          Add an agent
        </CutPress>
      </div>
      <AddAgent factory={factory} isOpen={adding} onClose={() => setAdding(false)} />
      {state.data === undefined || adds.length === 0 ? (
        <Told state={state} />
      ) : (
        <ul className="grid gap-4 @md/page:grid-cols-2 @5xl/page:grid-cols-3">
          {adds.map((add) => {
            const agent = add.state === 'missing' ? undefined : agents.find((one) => one.name === add.item);
            return (
              <li key={add.name} className="min-w-0">
                {agent === undefined ? (
                  <MissingAdd add={add} remove={removeOf(add)} />
                ) : (
                  <AddedCard add={add} agent={agent} factory={factory} remove={removeOf(add)} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {remove.error instanceof Error && <Refusal error={remove.error} not="Not removed" />}
    </section>
  );
}
