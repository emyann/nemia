import { Body, Skeleton, Title } from '@/components/ui/ds';
import { Reading, ReadingLines } from './Reading';
import { ReadTrouble } from './ReadTrouble';

/** A bar's body for the run `id` not read yet: that it is read, or, with `error`, why the read failed. */
export function Unread({ id, error }: { id: string; error: unknown }) {
  return error ? (
    <ReadTrouble what={`the run ${id}`} error={error} />
  ) : (
    <Reading label="Reading the run…" className="flex flex-col gap-4">
      <Title size="medium" component="div">
        <Skeleton className="w-1/2" />
      </Title>
      <Body size="medium" component="div">
        <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} />
      </Body>
      <Skeleton shape="rectangle" className="h-40" />
    </Reading>
  );
}
