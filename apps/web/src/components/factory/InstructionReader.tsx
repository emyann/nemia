/**
 * What Nemia reads in a factory (NEMIA.md), read in place of the settings' cards: a back link, a line on what it is, and the instruction in
 * an outline and a reader (`OutlineReader`). Kept in the store it is edited in place; read from a folder's file it is read only, edited
 * in the checkout. Its ⋯ holds where it is kept: the store, NEMIA.md, another file of the folder, and Clear, asked twice, while the store
 * keeps words. A change sets what the page shows from the api's answer; a refusal is shown in the api's words.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Reading, TextLink, PendingButton, PendingIconButton } from '@/components/look';
import { Body, Button, Menu, Skeleton, TextField, Title } from '@/components/ui/ds';
import {
  clearInstruction,
  factoryInstructionQuery,
  placeInstruction,
  resetInstructionPlace,
  writeInstruction,
  type FactoryInstruction as Instruction,
} from '@/lib/api/factories';
import { Failure } from './Failure';
import { OutlineReader } from './OutlineReader';

/**
 * What a person asks of the instruction's place: kept in the store, read from NEMIA.md, asked `by` the menu or by the path's form left
 * empty, read from another file, or cleared.
 */
type Change = { kind: 'clear' } | { kind: 'store' } | { kind: 'path'; path: string } | { kind: 'reset'; by: 'menu' | 'form' };

/** Which control a change was pressed on, the one that waits while it is out. */
const pressedOn = (change: Change) =>
  change.kind === 'clear' ? 'question' : change.kind === 'path' ? 'form' : change.kind === 'store' ? 'menu' : change.by;

/** The write a change sends, answered with the instruction as it then reads. */
const sent = (name: string, change: Change) =>
  change.kind === 'clear'
    ? clearInstruction(name)
    : change.kind === 'store'
      ? placeInstruction(name, { store: true })
      : change.kind === 'path'
        ? placeInstruction(name, { path: change.path })
        : resetInstructionPlace(name);

/** The path of a file of the factory's first folder to read the instruction from, with its press. */
function PathForm({
  data,
  pending,
  held,
  onChange,
}: {
  data: Instruction;
  pending: boolean;
  held: boolean;
  onChange: (change: Change) => void;
}) {
  const [path, setPath] = useState(data.path ?? '');
  const asked = path.trim();
  return (
    <form
      aria-label="Read it from a file in the folder"
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(asked ? { kind: 'path', path: asked } : { kind: 'reset', by: 'form' });
      }}
    >
      <TextField
        label="File path"
        supportingText="From the factory's first folder."
        value={path}
        onChange={setPath}
        placeholder="NEMIA.md"
        inputClassName="font-mono"
        className="min-w-60 flex-1"
      />
      <PendingButton type="submit" variant="outlined" pending={pending} isDisabled={held}>
        Read
      </PendingButton>
    </form>
  );
}

/** The question before the store's words go: Clear, or Keep them. */
function ClearAsks({ pending, held, onClear, onKeep }: { pending: boolean; held: boolean; onClear: () => void; onKeep: () => void }) {
  return (
    <Body component="span" size="small" data-instruction-clear-asks className="flex flex-wrap items-center gap-2 text-on-surface-variant">
      Clear the stored words?
      <PendingButton variant="outlined" color="error" size="xsmall" pending={pending} isDisabled={held} onPress={onClear}>
        Clear
      </PendingButton>
      <Button variant="outlined" size="xsmall" isDisabled={held} onPress={onKeep}>
        Keep them
      </Button>
    </Body>
  );
}

/** What a person needs to know of an instruction read from a folder's file: it is not written here. */
function FolderNote({ data }: { data: Instruction }) {
  return (
    <Body component="p" size="small" className="text-on-surface-variant">
      {data.words === null && data.error === null ? 'No file there yet. ' : ''}
      Edited in the checkout, not here.
      {data.stored && ' An unread copy stays in the store.'}
    </Body>
  );
}

/**
 * The ⋯ of the reader: where the instruction is kept. It waits while a place picked in it is `pending`, and is off while another change
 * is out.
 */
function KeptMenu({
  data,
  pending,
  held,
  ask,
  onPlace,
  onClear,
}: {
  data: Instruction;
  pending: boolean;
  held: boolean;
  ask: (change: Change) => void;
  onPlace: () => void;
  onClear: () => void;
}) {
  return (
    <Menu
      placement="bottom end"
      triggerButton={
        <PendingIconButton
          pending={pending}
          isDisabled={held}
          variant="standard"
          size="xsmall"
          icon={Ellipsis}
          aria-label="Where it is kept"
          data-instruction-menu
        />
      }
      items={[
        ...(data.store ? [] : [{ id: 'store', label: 'Keep in store', onAction: () => ask({ kind: 'store' }) }]),
        ...(data.store || data.path !== null
          ? [{ id: 'reset', label: 'Back to NEMIA.md', onAction: () => ask({ kind: 'reset', by: 'menu' }) }]
          : []),
        { id: 'path', label: 'Read another file…', onAction: onPlace },
        ...(data.store && data.stored ? [{ id: 'clear', label: 'Clear…', onAction: onClear }] : []),
      ]}
    />
  );
}

/** The instruction of the factory `name`, marked `data-factory-instruction`. */
export function InstructionReader({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const query = factoryInstructionQuery(name);
  const { data, error } = useQuery(query);
  const [placing, setPlacing] = useState(false);
  const [asking, setAsking] = useState(false);
  const wrote = (now: Instruction) => {
    queryClient.setQueryData(query.queryKey, now);
    void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true });
  };
  const change = useMutation({
    mutationFn: (asked: Change) => sent(name, asked),
    onSuccess: (now) => {
      setPlacing(false);
      setAsking(false);
      wrote(now);
    },
  });
  const ask = (asked: Change) => {
    change.reset();
    change.mutate(asked);
  };
  const held = change.isPending;
  const out = change.isPending ? pressedOn(change.variables) : null;
  return (
    <section aria-label="Instruction" data-factory-instruction className="flex flex-col gap-4">
      <TextLink to="/factories/$factory/settings" params={{ factory: name }} search={{}} data-instruction-back>
        Factory
      </TextLink>
      <div className="flex flex-col gap-1">
        <Title component="h2" size="large">
          Instruction
        </Title>
        <Body component="p" size="medium" className="text-on-surface-variant">
          Read before operating here. No step is told it.
        </Body>
      </div>
      {data === undefined ? (
        error instanceof Error ? (
          <ReadTrouble what="the instruction" error={error} className="text-on-surface-variant" />
        ) : (
          <Reading label="Reading instruction…" className="flex flex-col gap-2">
            <Skeleton shape="rectangle" className="h-32" />
          </Reading>
        )
      ) : (
        <div data-instruction-kept={data.store ? 'store' : 'folder'} className="flex flex-col gap-4">
          <Body component="p" size="small" data-instruction-file className="font-mono break-all text-on-surface-variant">
            {data.store ? 'Kept in the store: ' : "In the factory's folder: "}
            {data.file}
          </Body>
          {data.error !== null && <Failure data-instruction-error>Unreadable, so not used: {data.error}</Failure>}
          {!data.store && <FolderNote data={data} />}
          {asking && (
            <ClearAsks pending={out === 'question'} held={held} onClear={() => ask({ kind: 'clear' })} onKeep={() => setAsking(false)} />
          )}
          {placing && <PathForm key={data.path ?? ''} data={data} pending={out === 'form'} held={held} onChange={ask} />}
          {change.isError && <Failure data-instruction-refused>Not moved: {change.error.message}</Failure>}
          <OutlineReader
            words={data.words ?? ''}
            label="Instruction"
            editable={data.store}
            save={(words) => writeInstruction(name, words).then(wrote)}
            menu={
              <KeptMenu
                data={data}
                pending={out === 'menu'}
                held={held}
                ask={ask}
                onPlace={() => setPlacing(true)}
                onClear={() => setAsking(true)}
              />
            }
          />
        </div>
      )}
    </section>
  );
}
