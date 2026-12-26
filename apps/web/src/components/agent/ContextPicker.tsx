import { useId } from 'react';
import { waitTitle } from '@/lib/blocking';
import { useQuery } from '@tanstack/react-query';
import { concludedQuery } from '../../lib/api/runs.ts';
import type { RunView } from '../../lib/api/judged.ts';
import { standingOf, titleOf } from '../../lib/factory';
import { usePickerRuns } from '../../lib/pickerRuns.ts';
import { Markdown } from '../markdown/Markdown';
import { Pending, PendingButton, Reading, ReadingLines } from '@/components/look';
import { Body, Checkbox, Skeleton, Tag } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The runs a run reads as context (the CLI's `start --from`, a card's `from:`): the runs not finished, newest created first, then the
 * finished, newest finished first, a page of them and Show older for the next (`usePickerRuns`), each by its title and id, picked as many
 * as it reads. Reading is no wait: a run picked here holds nothing of the new run back. Which runs it may read is the package's to say
 * (`contextRefusal`), and its refusal is shown with the start's or the card's write. Each pick shows what it would hand
 * (`ConcludedPreview`). While a pick is `pending` the look's wait stands beside the list's name and no box is ticked or cleared, each
 * keeping its look and the focus. `label` names the list for a person and a page.
 */
export function ContextPicker({
  selected,
  onChange,
  label = 'Reads',
  pending = false,
}: {
  selected: readonly string[];
  onChange: (context: string[]) => void;
  label?: string;
  pending?: boolean;
}) {
  const runs = usePickerRuns();
  const legend = useId();
  const listed = runs.reading ? null : [...runs.open, ...runs.finished].map(listedOf);

  return (
    <fieldset aria-labelledby={legend} data-context-picker className="min-w-0 space-y-1.5">
      <Body size="medium" component="legend" id={legend} className="flex items-center gap-2 font-medium">
        {label}
        {pending && <Pending size={16} />}
      </Body>
      <Body size="small">Takes what it has now; doesn't wait.</Body>
      {runs.error ? (
        <ReadTrouble what="the runs to read" error={runs.error} size="small" />
      ) : !listed ? (
        <Reading label="Reading runs…" className="divide-y divide-outline-variant border border-outline">
          {[0, 1, 2].map((at) => (
            <Body size="medium" component="div" key={at} className="flex items-center gap-2 px-2 py-1">
              <Skeleton shape="rectangle" className="size-4" />
              <Skeleton className="flex-1" />
              <Skeleton className="w-16" />
            </Body>
          ))}
        </Reading>
      ) : !listed.length ? (
        <Body size="small">No run to read.</Body>
      ) : (
        <ul aria-label="Runs to read" className="max-h-44 divide-y divide-outline-variant overflow-y-auto border border-outline">
          {listed.map((run) => (
            <li key={run.id} data-run={run.id}>
              <Checkbox
                value={run.id}
                isReadOnly={pending}
                isSelected={selected.includes(run.id)}
                onChange={(checked) => onChange(checked ? [...selected, run.id] : selected.filter((id) => id !== run.id))}
                className="flex w-full cursor-pointer px-2 hover:bg-surface-container-high"
              >
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span data-run-title className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]" title={run.title}>
                    {run.title}
                  </span>
                  <Body size="small" component="span" colorRole="on-surface-variant" className="hidden shrink-0 font-mono @md/page:inline">
                    {run.id}
                  </Body>
                  <Body size="small" component="span" colorRole="on-surface-variant" data-standing className="shrink-0" title={run.waits}>
                    {run.standing}
                  </Body>
                </span>
              </Checkbox>
            </li>
          ))}
        </ul>
      )}
      {!runs.error && runs.more && <ShowOlder pending={runs.olderReading} onPress={runs.older} />}
      {selected.map((id) => (
        <ConcludedPreview key={id} run={id} />
      ))}
    </fieldset>
  );
}

/**
 * What a picked run would hand, as the api answers it (`concludedQuery`): its section drawn as markdown, under its id, with a `not
 * succeeded,
 * not judged` badge for a run that has not succeeded; or why it could not be read.
 */
export function ConcludedPreview({ run }: { run: string }) {
  const concluded = useQuery(concludedQuery(run));
  return (
    <section data-concluded={run} className="space-y-1 border border-outline-variant p-2">
      <Body size="small" component="h4" colorRole="on-surface-variant" className="flex flex-wrap items-center gap-2">
        <span>
          What <span className="font-mono">{run}</span> hands
        </span>
        {concluded.data && !concluded.data.succeeded && (
          <Tag variant="outlined" data-not-succeeded className="border-dotted">
            not succeeded, not judged
          </Tag>
        )}
      </Body>
      {concluded.error ? (
        <ReadTrouble what="what it concluded" error={concluded.error} size="small" />
      ) : !concluded.data ? (
        <Reading label="Reading results…" className="p-2">
          <Body size="small" component="div" className="contents">
            <ReadingLines widths={['w-full', 'w-5/6', 'w-1/2']} />
          </Body>
        </Reading>
      ) : (
        <Body size="small" component="div" className="contents">
          <Markdown level={5} className="max-h-60 overflow-y-auto bg-surface-container-highest/60 p-2">
            {concluded.data.section}
          </Markdown>
        </Body>
      )}
    </section>
  );
}

/** A run to read, as the list draws it. */
const listedOf = (run: RunView) => ({ id: run.id, title: titleOf(run), standing: standingOf(run), waits: waitTitle(run.waiting) });

/**
 * Show older, under a picker's list: asks for the next, older page of the finished runs (`usePickerRuns`'s `older`), `pending` while it is
 * read.
 */
export function ShowOlder({ pending, onPress }: { pending: boolean; onPress: () => void }) {
  return (
    <PendingButton variant="tonal" size="xsmall" data-picker-older pending={pending} onPress={onPress}>
      Show older
    </PendingButton>
  );
}
