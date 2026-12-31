/** The one line that warns of the files a folder step left in its work folder, where it left any. */
import { type WorkLeft as Left, workLeftWords } from 'objects';
import { Body } from 'ui/ds';

/**
 * How many files a step left in its work folder and their size; nothing where it left none.
 * @param props.left What it left, absent where it left nothing.
 */
export function WorkLeft({ left }: { left: Left | undefined }) {
  if (left === undefined) return null;
  return (
    <Body size="small" component="p" colorRole="on-surface-variant" data-work-left className="m-0 wrap-anywhere">
      {workLeftWords(left)}
    </Body>
  );
}
