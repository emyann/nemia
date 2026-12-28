/** The row of a gate's file with no preview, the same while the gate asks (`GateOwed`) and once it is answered (`GateFilesAnswered`). */
import type { ReactNode } from 'react';
import { FileLabel } from '@/components/look';
import { Body, Chip } from '@/components/ui/ds';

/**
 * A file with no preview: a chip that opens it in a new tab, a word where it was added or removed, and what is said or asked of it.
 * @param props.path The file's path, from the root of the repository.
 * @param props.url Where it is read.
 * @param props.says The word of how the branch changed it; undefined for a modified one.
 * @param props.children What stands under it: its answers, or the answer it got.
 */
export function OwedRow({ path, url, says, children }: { path: string; url: string; says: string | undefined; children: ReactNode }) {
  return (
    <li data-owed-row={path} title={path} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip href={url} target="_blank" rel="noreferrer" className="max-w-full" classNames={{ label: 'min-w-0' }}>
          <FileLabel name={path} />
        </Chip>
        {says !== undefined && (
          <Body size="small" component="span" colorRole="on-surface-variant">
            {says}
          </Body>
        )}
      </div>
      {children}
    </li>
  );
}
