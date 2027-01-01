/** A file a gate lists that the frame cannot show, by its name. Nothing moves. */
'use client';

import type { ReactNode } from 'react';
import type { owedFiles } from '../facts/gateOwed.ts';
import { Chip } from '../ds/index.ts';
import { FileLabel } from './FileName.tsx';
import { FileSaid } from './FilesFrame.tsx';

/**
 * A file with no preview: a chip that opens it in a new tab, the word of how it changed and its step's sentence, and what is asked of it.
 * @param props.file The file: its path from the root of the repository, where it is read, and what is said of it.
 * @param props.children What stands under it: its answers, or the answer it got.
 */
export function OwedRow({
  file: { path, url, mark, says },
  children,
}: {
  file: Pick<ReturnType<typeof owedFiles>[number], 'path' | 'url' | 'mark' | 'says'>;
  children: ReactNode;
}) {
  return (
    <li data-owed-row={path} title={path} className="flex min-w-0 flex-col gap-2">
      <div>
        <Chip href={url} target="_blank" rel="noreferrer" className="max-w-full" classNames={{ label: 'min-w-0' }}>
          <FileLabel name={path} />
        </Chip>
      </div>
      <FileSaid mark={mark} says={says ?? null} />
      {children}
    </li>
  );
}
