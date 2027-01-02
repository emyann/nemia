import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_NAMESPACE, PRODUCT_STATES, type Product } from 'objects';
import { SuggestField, SelectField } from '@/components/look';
import { Body } from 'ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import { ALL, factoryChoices, factoryChosen, factoryPicked, type FilesSearch, mayBeRun } from '@/lib/files';
import { STATE_WORDS } from './FileRow';

/** What a filter writes of the page's search: a key it gives undefined is taken off it. */
export type FilesMove = { readonly [K in keyof FilesSearch]?: FilesSearch[K] | undefined };

const STATES = [{ id: ALL, label: 'All' }, ...PRODUCT_STATES.map((state) => ({ id: state, label: STATE_WORDS[state] }))];
const ORIGINS = [
  { id: ALL, label: 'All' },
  { id: 'removed', label: 'Deleted runs' },
];

/** The Run filter: one run by its whole id, picked among those of the files read or given with Enter; emptied, it narrows nothing. */
function RunFilter({ run, files, onMove }: { run: string; files: readonly Product[]; onMove: (to: FilesMove) => void }) {
  const [text, setText] = useState(run);
  const [asked, setAsked] = useState(run);
  const [refused, setRefused] = useState(false);
  if (asked !== run) {
    setAsked(run);
    setText(run);
    setRefused(false);
  }
  const runs = [...new Set(files.map(({ spec }) => spec.run))].filter((one) => one.includes(text.trim()));
  const submit = (typed: string) => {
    const id = typed.trim();
    const fits = id === '' || mayBeRun(id);
    setRefused(!fits);
    if (fits) onMove({ run: id === '' ? undefined : id });
  };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <SuggestField
        label="Run"
        text={text}
        onText={(to) => {
          setText(to);
          setRefused(false);
          if (to === '' && run !== '') onMove({ run: undefined });
        }}
        suggestions={runs.map((id) => ({ id, label: id }))}
        onPick={(id) => onMove({ run: id })}
        onSubmit={submit}
        placeholder="Full run id"
        className="min-w-0"
      />
      {refused && (
        <Body size="small" component="p" role="alert" data-run-refused className="text-failure">
          Not one run id.
        </Body>
      )}
    </div>
  );
}

/**
 * The filters of the list: its factory, its run, its state and where its files come from, one under another where the page is narrow. The
 * deleted factories offered are those the files read name, which is said while others may be; and the files of the default factory hold
 * those kept from every deleted one, which is said where it is chosen.
 * @param props.search The page's search.
 * @param props.files The files read.
 * @param props.partial Whether files not read may name another deleted factory.
 * @param props.onMove Writes a filter to the page's address.
 */
export function FileFilters({
  search,
  files,
  partial,
  onMove,
}: {
  search: FilesSearch;
  files: readonly Product[];
  partial: boolean;
  onMove: (to: FilesMove) => void;
}) {
  const { data: factories = [] } = useQuery(factoriesQuery);
  const live = factories.map(({ name }) => name);
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Filters" className="grid gap-4 @lg/page:grid-cols-2 @4xl/page:grid-cols-4">
        <SelectField
          label="Factory"
          choices={factoryChoices(live, files, search)}
          value={factoryChosen(search)}
          onChange={(id) => onMove(factoryPicked(id))}
          className="min-w-0"
        />
        <RunFilter run={search.run ?? ''} files={files} onMove={onMove} />
        <SelectField
          label="State"
          choices={STATES}
          value={search.state ?? ALL}
          onChange={(id) => onMove({ state: PRODUCT_STATES.find((state) => state === id) })}
          className="min-w-0"
        />
        <SelectField
          label="Origin"
          choices={ORIGINS}
          value={search.owner ?? ALL}
          onChange={(id) => onMove({ owner: id === 'removed' ? id : undefined })}
          className="min-w-0"
        />
      </div>
      {search.namespace === DEFAULT_NAMESPACE && (
        <Body size="small" component="p" colorRole="on-surface-variant" data-files-default>
          Includes files kept from deleted factories.
        </Body>
      )}
      {partial && (
        <Body size="small" component="p" colorRole="on-surface-variant" data-files-partial>
          Factory offers a deleted one once its files are listed.
        </Body>
      )}
    </div>
  );
}
