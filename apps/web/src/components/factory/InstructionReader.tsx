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
import { Reading, TextLink } from '@/components/look';
import { Button, IconButton, Menu, Skeleton, TextField } from '@/components/ui/ds';
import {
  clearInstruction,
  factoryInstructionQuery,
  placeInstruction,
  resetInstructionPlace,
  writeInstruction,
  type FactoryInstruction as Instruction,
} from '@/lib/api/factories';
import { ink } from '@/lib/meaning';
import { OutlineReader } from './OutlineReader';

/** What a person asks of the instruction's place: kept in the store, read from NEMIA.md, read from another file, or cleared. */
type Change = { kind: 'clear' } | { kind: 'store' } | { kind: 'path'; path: string } | { kind: 'reset' };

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
function PathForm({ data, pending, onChange }: { data: Instruction; pending: boolean; onChange: (change: Change) => void }) {
  const [path, setPath] = useState(data.path ?? '');
  const asked = path.trim();
  return (
    <form
      aria-label="Read it from a file in the folder"
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(asked ? { kind: 'path', path: asked } : { kind: 'reset' });
      }}
    >
      <TextField
        label="A file of the factory's first folder, by its path from there"
        value={path}
        onChange={setPath}
        placeholder="NEMIA.md"
        inputClassName="font-mono"
        className="min-w-60 flex-1"
      />
      <Button type="submit" variant="outlined" isDisabled={pending}>
        Read this file
      </Button>
    </form>
  );
}

/** The question before the store's words go: Clear, or Keep them. */
function ClearAsks({ pending, onClear, onKeep }: { pending: boolean; onClear: () => void; onKeep: () => void }) {
  return (
    <span data-instruction-clear-asks className="flex flex-wrap items-center gap-2 text-body-small text-on-surface-variant">
      Remove the words the store keeps?
      <Button variant="outlined" color="error" size="xsmall" isDisabled={pending} onPress={onClear}>
        Clear
      </Button>
      <Button variant="outlined" size="xsmall" isDisabled={pending} onPress={onKeep}>
        Keep them
      </Button>
    </span>
  );
}

/** What a person needs to know of an instruction read from a folder's file: it is not written here. */
function FolderNote({ data }: { data: Instruction }) {
  return (
    <p className="text-body-small text-on-surface-variant">
      {data.words === null && data.error === null ? 'No file there yet: the factory has no instruction until one is written there. ' : ''}
      It is edited in the checkout, with the code it speaks of: this page does not write it.
      {data.stored &&
        " The store still holds an instruction for this factory, unread while the folder's file is: keep it in the store to read it again."}
    </p>
  );
}

/** The ⋯ of the reader: where the instruction is kept. */
function KeptMenu({
  data,
  ask,
  onPlace,
  onClear,
}: {
  data: Instruction;
  ask: (change: Change) => void;
  onPlace: () => void;
  onClear: () => void;
}) {
  return (
    <Menu
      placement="bottom end"
      triggerButton={<IconButton variant="standard" size="xsmall" icon={Ellipsis} aria-label="Where it is kept" data-instruction-menu />}
      items={[
        ...(data.store ? [] : [{ id: 'store', label: 'Keep it in the store', onAction: () => ask({ kind: 'store' }) }]),
        ...(data.store || data.path !== null ? [{ id: 'reset', label: 'Back to NEMIA.md', onAction: () => ask({ kind: 'reset' }) }] : []),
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
  return (
    <section aria-label="What Nemia reads here" data-factory-instruction className="flex flex-col gap-4">
      <TextLink to="/factories/$factory/settings" params={{ factory: name }} search={{}} data-instruction-back>
        Factory
      </TextLink>
      <div className="flex flex-col gap-1">
        <h2 className="text-title-large">What Nemia reads here</h2>
        <p className="text-body-medium text-on-surface-variant">
          Read by whoever operates this factory, before acting here. No step is told it.
        </p>
      </div>
      {data === undefined ? (
        error instanceof Error ? (
          <ReadTrouble what="the instruction" error={error} className="text-on-surface-variant" />
        ) : (
          <Reading label="Reading the instruction…" className="flex flex-col gap-2">
            <Skeleton shape="rectangle" className="h-32" />
          </Reading>
        )
      ) : (
        <div data-instruction-kept={data.store ? 'store' : 'folder'} className="flex flex-col gap-4">
          <p data-instruction-file className="font-mono text-body-small break-all text-on-surface-variant">
            {data.store ? 'Kept in the store: ' : "Kept in a file of the factory's folder: "}
            {data.file}
          </p>
          {data.error !== null && (
            <p role="alert" data-instruction-error className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>
              This file does not read, so it is not the instruction: {data.error}
            </p>
          )}
          {!data.store && <FolderNote data={data} />}
          {asking && <ClearAsks pending={change.isPending} onClear={() => ask({ kind: 'clear' })} onKeep={() => setAsking(false)} />}
          {placing && <PathForm key={data.path ?? ''} data={data} pending={change.isPending} onChange={ask} />}
          {change.isError && (
            <p role="alert" data-instruction-refused className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>
              Not moved: {change.error.message}
            </p>
          )}
          <OutlineReader
            key={data.words ?? ''}
            words={data.words ?? ''}
            label="What Nemia reads here"
            editable={data.store}
            save={(words) => writeInstruction(name, words).then(wrote)}
            menu={<KeptMenu data={data} ask={ask} onPlace={() => setPlacing(true)} onClear={() => setAsking(true)} />}
          />
        </div>
      )}
    </section>
  );
}
