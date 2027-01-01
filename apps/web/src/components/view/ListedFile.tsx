/**
 * A file of the list of every run's, in the viewer's sheet: read by its name in the list (`productQuery`), never through its run, which
 * may be gone, so it stands alone, with no tree of files beside it. Over it, the run and the step it came from, Download and Remove; then
 * the file in the board's one frame or reader (`ViewedFile`), or why there is nothing to show.
 */
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ReadTrouble } from '@/components/look';
import { fileKey } from 'ui/facts/fileKey';
import { Body, Button } from 'ui/ds';
import { productQuery, productFileUrl } from '@/lib/api/products';
import { ReadRefusal } from '@/lib/api/read';
import { cameFrom, factorySaid, fileFactsOf } from '@/lib/files';
import { factsOfFile, runFileOpens } from '@/lib/runFiles';
import { FileOrigin } from '../files/FileOrigin';
import { RemoveFile } from '../files/RemoveFile';
import { FileReading } from './FileReading';
import { Framed, InReader } from './ViewedFile';

/** Puts the focus on the page's list where the sheet, closed, gave it back to nothing: the row that opened it has gone. */
const focusOnList = () => {
  if (document.activeElement === document.body) document.querySelector<HTMLElement>('[data-files-list]')?.focus();
};

/**
 * The file the list names `name`, once it is read; where the list no longer has it, that it is gone.
 * @param props.name The file's name in the list.
 * @param props.onRemoved Closes the sheet, once the file is removed from it; the focus then goes to the list, by `focusOnList`.
 */
export function ListedFile({ name, onRemoved }: { name: string; onRemoved: () => void }) {
  const { data: product, error } = useQuery(productQuery(name));
  const removed = useRef(false);
  useEffect(
    () => () => {
      if (removed.current) requestAnimationFrame(() => requestAnimationFrame(focusOnList));
    },
    [],
  );
  if (!product && error instanceof ReadRefusal && error.status === 404)
    return (
      <Body size="medium" data-viewer="missing" className="text-failure">
        This file is no longer listed.
      </Body>
    );
  if (!product) return error ? <ReadTrouble what="the file" error={error} /> : <FileReading name="file" />;
  const file = fileFactsOf(product);
  const opens = runFileOpens(factsOfFile(file));
  const { path } = product.spec;
  return (
    <div data-viewer-listed={product.status.state} className="@container/viewer flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Body size="medium" component="div" className="min-w-0">
          <FileOrigin file={product} />
          <Body size="small" component="span" colorRole="on-surface-variant" className="block wrap-anywhere">
            {factorySaid(cameFrom(product))}
          </Body>
        </Body>
        <div className="ml-auto flex gap-2">
          {'url' in file && opens !== 'download' && (
            <Button variant="outlined" size="xsmall" href={productFileUrl(product)} download={path.slice(path.lastIndexOf('/') + 1)}>
              Download
            </Button>
          )}
          <RemoveFile
            file={product}
            drawn="word"
            onRemoved={() => {
              removed.current = true;
              onRemoved();
            }}
          />
        </div>
      </div>
      {opens === 'frame' ? <Framed files={[file]} shown={fileKey(file)} onShow={() => undefined} /> : <InReader file={file} />}
    </div>
  );
}
