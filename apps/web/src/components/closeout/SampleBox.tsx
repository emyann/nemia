import { Button } from 'ui/ds';
import { FormField } from '@/components/look';
import type { PreviewSample } from '@/lib/useViewPreview';
import type { ViewKey } from '@/lib/viewCheck';
import { refusalLinesOf } from '@/lib/viewPreview';
import { RefusalLines } from './RefusalLines';

/**
 * The output a form's views are filled with, under their drawings: Edit opens it as JSON, started from the values drawn, and Reset goes
 * back to values Nemia makes. It says where the text stops reading, and what the preview refuses of it. It is the page's, and never
 * stored. It draws nothing but under the last view written, `at` the one it is placed under.
 */
export function SampleBox({ sample, at }: { sample: PreviewSample; at: ViewKey }) {
  const { text, onText, trouble, refusals, output, under } = sample;
  if (at !== under || (text === null && output === null && refusals.length === 0)) return null;
  const closed = text === null;
  return (
    <div data-view-sample={closed ? 'made' : 'given'} className="flex min-w-0 flex-col gap-3">
      {!closed && (
        <FormField
          label="Sample"
          area="medium"
          mono
          value={text}
          onChange={onText}
          isInvalid={trouble !== null}
          errorMessage={trouble ?? undefined}
        />
      )}
      <RefusalLines lines={refusalLinesOf(refusals)} />
      <Button
        variant="outlined"
        size="xsmall"
        aria-label={closed ? 'Edit sample' : 'Reset sample'}
        className="self-start"
        onPress={() => onText(closed ? JSON.stringify(output ?? {}, null, 2) : null)}
      >
        {closed ? 'Edit' : 'Reset'}
      </Button>
    </div>
  );
}
