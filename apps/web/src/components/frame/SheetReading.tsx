import { Reading, ReadingLines } from '@/components/look';
import { Body, Skeleton } from '@/components/ui/ds';

/**
 * What the frame's side sheet draws while the code of what it shows is on its way: a panel's title, then its lines. `label` is the line
 * it stands in for ("Reading chat…").
 */
export function SheetReading({ label }: { label: string }) {
  return (
    <Reading label={label} className="flex flex-col gap-6 p-4">
      <Skeleton className="h-7 w-1/2" />
      <Body size="medium" component="div">
        <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3', 'w-full', 'w-3/4']} className="gap-3" />
      </Body>
    </Reading>
  );
}
