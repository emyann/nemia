import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PRODUCT_STATES, type Product } from 'objects';
import { CutComboBox, CutSelect } from '@/components/look';
import { Body } from 'ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import { ALL, factoryChoices, factoryChosen, factoryPicked, type FilesSearch } from '@/lib/files';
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
  if (asked !== run) {
    setAsked(run);
    setText(run);
  }
  const runs = [...new Set(files.map(({ spec }) => spec.run))].filter((one) => one.includes(text.trim()));
  return (
    <CutComboBox
      label="Run"
      text={text}
      onText={(to) => {
        setText(to);
        if (to === '' && run !== '') onMove({ run: undefined });
      }}
      suggestions={runs.map((id) => ({ id, label: id }))}
      onPick={(id) => onMove({ run: id })}
      onSubmit={(id) => onMove({ run: id })}
      placeholder="Full run id"
      className="min-w-0"
    />
  );
}

/**
 * The filters of the list: its factory, its run, its state and where its files come from, one under another where the page is narrow. The
 * deleted factories offered are those the files read name, which is said while there are more to read.
 * @param props.search The page's search.
 * @param props.files The files read.
 * @param props.more Whether there are files not read yet.
 * @param props.onMove Writes a filter to the page's address.
 */
export function FileFilters({
  search,
  files,
  more,
  onMove,
}: {
  search: FilesSearch;
  files: readonly Product[];
  more: boolean;
  onMove: (to: FilesMove) => void;
}) {
  const { data: factories = [] } = useQuery(factoriesQuery);
  const live = factories.map(({ name }) => name);
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Filters" className="grid gap-4 @lg/page:grid-cols-2 @4xl/page:grid-cols-4">
        <CutSelect
          label="Factory"
          choices={factoryChoices(live, files, search)}
          value={factoryChosen(search)}
          onChange={(id) => onMove(factoryPicked(id))}
          className="min-w-0"
        />
        <RunFilter run={search.run ?? ''} files={files} onMove={onMove} />
        <CutSelect
          label="State"
          choices={STATES}
          value={search.state ?? ALL}
          onChange={(id) => onMove({ state: PRODUCT_STATES.find((state) => state === id) })}
          className="min-w-0"
        />
        <CutSelect
          label="Origin"
          choices={ORIGINS}
          value={search.owner ?? ALL}
          onChange={(id) => onMove({ owner: id === 'removed' ? id : undefined })}
          className="min-w-0"
        />
      </div>
      {more && (
        <Body size="small" component="p" colorRole="on-surface-variant" data-files-partial>
          Factory offers a deleted one once its files are listed below.
        </Body>
      )}
    </div>
  );
}
