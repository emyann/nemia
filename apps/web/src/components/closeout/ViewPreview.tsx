import type { KeyboardEvent } from 'react';
import type { ViewPreviewAsked } from 'objects';
import { Body, Label } from 'ui/ds';
import { Reading, ReadingLines, TriedView, WholeView } from 'ui/parts';
import type { View } from 'ui/facts/viewParts';
import { ReadTrouble, Rereading } from '@/components/look';
import type { PreviewDrawn, PreviewShown } from '@/lib/useViewPreview';
import { refusalLinesOf } from '@/lib/viewPreview';
import { RefusalLines } from './RefusalLines';

/** The word over a drawing that is not simply of the view as it is now, filled with a person's own sample. */
const wordOf = ({ stand, drawn }: PreviewShown) => {
  if (stand === 'first' || stand === 'kept') return 'Waiting';
  if (stand === 'old') return 'Previous';
  return stand === 'now' && drawn?.sample === 'made' ? 'Example' : '';
};

/** Keeps Enter in a field of the drawing from sending the form round it: heard on its way down, since an amount's field never lets it up. */
const keepEnter = (event: KeyboardEvent) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
};

/** The view filled, by the parts a real one is drawn with. A gate's is answered in place, and starts again once it asks other things. */
function Filled({ use, drawn: { view: served, plain } }: { use: ViewPreviewAsked['use']; drawn: PreviewDrawn }) {
  const view = served as View;
  if (use === 'closeout') return <WholeView view={view} plain={plain} />;
  return <TriedView key={JSON.stringify(plain.data.output)} view={view} plain={plain} />;
}

/**
 * A view drawn before it is saved, for `use`, a closeout read or a gate answered, from what the api's preview answered (`shown`,
 * `useViewPreview`): under the word Preview, the drawing of the view as it is now or the last good one, and a word where it is either
 * waited for, an older one, or filled with example values; then what the preview refuses. An answer given to a gate here is kept here and
 * sent nowhere. It draws nothing where there is nothing to say.
 */
export function ViewPreview({ use, shown }: { use: ViewPreviewAsked['use']; shown: PreviewShown }) {
  const { stand, drawn, refusals, error, barred } = shown;
  if (barred)
    return (
      <Body component="p" size="small" data-preview-barred className="m-0 text-on-surface-variant">
        Only an editor can preview a view.
      </Body>
    );
  if (stand === 'none' && refusals.length === 0 && error === null) return null;
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- it only hears the keys of the fields it holds
    <div
      role="group"
      aria-label={use === 'gate' ? 'Gate preview' : 'Closeout preview'}
      data-view-preview={use}
      data-stand={stand}
      className="flex min-w-0 flex-col gap-2"
      onKeyDownCapture={keepEnter}
    >
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <Label size="medium" component="span" className="text-on-surface-variant">
          Preview
        </Label>
        <Body component="span" size="small" role="status" className="text-on-surface-variant">
          {wordOf(shown)}
        </Body>
      </div>
      {stand === 'first' && (
        <Reading label="Drawing the view…" className="border border-outline-variant p-3">
          <ReadingLines widths={['w-1/2', 'w-5/6', 'w-2/3']} className="gap-2" />
        </Reading>
      )}
      {drawn !== null && (
        <Rereading rereading={stand === 'kept'} label="Drawing the view…" className="min-w-0 border border-outline-variant p-3">
          <Filled use={use} drawn={drawn} />
        </Rereading>
      )}
      <RefusalLines lines={refusalLinesOf(refusals)} />
      {error !== null && <ReadTrouble what="the preview" error={error} size="small" />}
    </div>
  );
}
