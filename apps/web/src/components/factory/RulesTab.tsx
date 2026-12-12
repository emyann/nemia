/**
 * A factory's rules, the Rules tab: what every agent hired into it is told, in an outline and a reader, edited in place (`OutlineReader`).
 * Its ⋯ holds the whole file to edit and Clear, asked twice, and the file's path is said under the head. A file that does not read is shown
 * whole, to edit, under the api's words. A write sets what the page shows from the api's answer and reads the rules again.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutPress, Reading } from '@/components/look';
import { Button, IconButton, Menu, Skeleton, TextField } from '@/components/ui/ds';
import { clearRules, factoryRulesQuery, writeRules, type FactoryRules } from '@/lib/api/factories';
import { ink } from '@/lib/meaning';
import { OutlineReader } from './OutlineReader';

/** The whole file as a text box, with Save and Cancel, for a file that does not read or one a person means to rewrite. */
function WholeFile({ words, onSave, onCancel }: { words: string; onSave: (words: string) => Promise<unknown>; onCancel: () => void }) {
  const [draft, setDraft] = useState(words);
  const writing = useMutation({ mutationFn: (next: string) => onSave(next), onSuccess: onCancel });
  const unchanged = draft.trim() === words.trim();
  return (
    <form
      aria-label="The whole rules file"
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() && !unchanged) writing.mutate(draft);
      }}
    >
      <TextField multiline label="Words" value={draft} onChange={setDraft} inputClassName="min-h-60 font-mono" />
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" pending={writing.isPending} isDisabled={!draft.trim() || unchanged}>
          Save
        </CutPress>
        <Button variant="outlined" isDisabled={writing.isPending} onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {writing.isError && (
        <p role="alert" data-rules-refused className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>
          Not saved: {writing.error.message}
        </p>
      )}
    </form>
  );
}

/** The question before the rules go: Clear, or Keep them. */
function ClearAsks({ pending, onClear, onKeep }: { pending: boolean; onClear: () => void; onKeep: () => void }) {
  return (
    <span data-rules-clear-asks className="flex flex-wrap items-center gap-2 text-body-small text-on-surface-variant">
      Remove the rules of this factory?
      <Button variant="outlined" color="error" size="xsmall" isDisabled={pending} onPress={onClear}>
        Clear
      </Button>
      <Button variant="outlined" size="xsmall" isDisabled={pending} onPress={onKeep}>
        Keep them
      </Button>
    </span>
  );
}

/** The rules of the factory `name`, marked `data-factory-rules`. */
export function RulesTab({ name }: { name: string }) {
  const queryClient = useQueryClient();
  const query = factoryRulesQuery(name);
  const { data, error } = useQuery(query);
  const [whole, setWhole] = useState(false);
  const [asking, setAsking] = useState(false);
  const wrote = (now: FactoryRules) => {
    queryClient.setQueryData(query.queryKey, now);
    void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true });
  };
  const save = (words: string) => writeRules(name, words).then(wrote);
  const clear = useMutation({ mutationFn: () => clearRules(name), onSuccess: (now) => (setAsking(false), wrote(now)) });
  if (data === undefined)
    return error instanceof Error ? (
      <ReadTrouble what="the rules" error={error} className="text-on-surface-variant" />
    ) : (
      <Reading label="Reading the rules…" className="flex flex-col gap-2">
        <Skeleton shape="rectangle" className="h-32" />
      </Reading>
    );
  const kept = data.words !== null || data.error !== null;
  const menu = (
    <Menu
      placement="bottom end"
      triggerButton={<IconButton variant="standard" size="xsmall" icon={Ellipsis} aria-label="More about the rules" data-rules-menu />}
      items={[
        ...(whole || data.error !== null ? [] : [{ id: 'whole', label: 'Edit the whole file', onAction: () => setWhole(true) }]),
        ...(kept ? [{ id: 'clear', label: 'Clear…', onAction: () => setAsking(true) }] : []),
      ]}
    />
  );
  return (
    <section aria-label="Rules" data-factory-rules className="flex flex-col gap-4">
      <p data-rules-told className="text-body-medium text-on-surface-variant">
        Told to every agent hired into this factory, after its custom instructions and before the step's own policy. Kept in{' '}
        <span data-rules-file className="font-mono text-body-small break-all">
          {data.file}
        </span>
        .
      </p>
      {data.error !== null && (
        <p role="alert" data-rules-error className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>
          These rules cannot be told, and no run starts in this factory until they can: {data.error}
        </p>
      )}
      {asking && <ClearAsks pending={clear.isPending} onClear={() => clear.mutate()} onKeep={() => setAsking(false)} />}
      {clear.isError && (
        <p role="alert" data-rules-refused className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>
          Not cleared: {clear.error.message}
        </p>
      )}
      {whole || data.error !== null ? (
        <>
          {kept && <div className="flex justify-end">{menu}</div>}
          <WholeFile key={data.words ?? ''} words={data.words ?? ''} onSave={save} onCancel={() => setWhole(false)} />
        </>
      ) : (
        <OutlineReader
          key={data.words ?? ''}
          words={data.words ?? ''}
          label="Rules"
          editable
          noun="rule"
          note="Runs already started keep the words they had."
          save={save}
          menu={menu}
        />
      )}
    </section>
  );
}
