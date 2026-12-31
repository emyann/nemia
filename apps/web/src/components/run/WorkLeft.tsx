/** The one line that warns of the files a folder step left in its work folder, where it left any. */
import { type WorkLeft as Left, workLeftWords } from 'objects';
import { Body } from 'ui/ds';
import { instantWords } from 'ui/facts/instant';
import { useNow } from 'ui/parts';

/**
 * How many files a step left in its work folder, their size and the day the folder goes, where it has one; nothing where it left none.
 * @param props.left What it left, absent where it left nothing.
 */
export function WorkLeft({ left }: { left: Left | undefined }) {
  const now = useNow(60_000);
  if (left === undefined) return null;
  return (
    <Body size="small" component="p" colorRole="on-surface-variant" data-work-left className="m-0 wrap-anywhere">
      {workLeftWords(left, left.goesAt === undefined ? undefined : instantWords(new Date(left.goesAt), new Date(now)))}
    </Body>
  );
}
