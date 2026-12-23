import { Reading, ReadingLines } from '@/components/look';
import { Body } from '@/components/ui/ds';

/** The shape of a file's lines while the file `name` is read, or the code that draws it is on its way. */
export function FileReading({ name }: { name: string }) {
  return (
    <Reading label={`Reading ${name}…`}>
      <Body size="medium" component="div">
        <ReadingLines widths={['w-1/2', 'w-full', 'w-11/12', 'w-5/6', 'w-full', 'w-2/3']} className="gap-1" />
      </Body>
    </Reading>
  );
}
