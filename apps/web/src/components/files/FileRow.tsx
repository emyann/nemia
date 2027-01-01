import { Download } from 'lucide-react';
import { bytesWords, type Product, type ProductState } from 'objects';
import { TextLink } from '@/components/look';
import { Body, Button, IconButton } from 'ui/ds';
import { treeWordOf } from 'ui/facts/fileForms';
import { FileName, Glyph } from 'ui/parts';
import { productFileUrl } from '@/lib/api/products';
import { cameFrom, fileActs } from '@/lib/files';
import { viewOpened } from '@/lib/viewAddress';
import { FileOrigin } from './FileOrigin';
import { RemoveFile } from './RemoveFile';

/** Each state of a file in a word. */
export const STATE_WORDS = { kept: 'Kept', removed: 'Removed', lost: 'Lost' } as const satisfies Record<ProductState, string>;

/** How each is drawn: a file that was lost is a failure. */
const STATE_TONES = {
  kept: 'text-on-surface-variant',
  removed: 'text-on-surface-variant',
  lost: 'text-failure',
} as const satisfies Record<ProductState, string>;

/**
 * One file of the list: its name, a link that opens it in the viewer's sheet where its bytes are there, over the folder it is in; the run
 * and the step it came from; its factory, a press that narrows the list to it; its size and its state; and Download and Remove. Stacked
 * where the list is narrow, a line of columns where it is wide; a long name is cut in its middle.
 * @param props.file The file, as the list has it.
 * @param props.onFactory Narrows the list to the file's factory.
 * @param props.onRemoved Told the file as it is after its removal.
 */
export function FileRow({ file, onFactory, onRemoved }: { file: Product; onFactory: () => void; onRemoved: (after: Product) => void }) {
  const { path, kind } = file.spec;
  const { state, size } = file.status;
  const slash = path.lastIndexOf('/');
  const name = path.slice(slash + 1);
  const { opens } = fileActs(file.status);
  const factory = cameFrom(file);
  return (
    <Body
      size="medium"
      component="div"
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 @4xl/files:grid-cols-[minmax(0,4fr)_minmax(0,4fr)_minmax(0,3fr)_5rem_5rem_4.5rem]"
    >
      <div className="flex min-w-0 items-start gap-2">
        <Glyph name={kind === 'image' ? 'picture' : treeWordOf(name, null).glyph} size={16} className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <span className="flex min-w-0 font-mono">
            {opens ? (
              <TextLink
                to="."
                search={(prev: object) => viewOpened(prev, { of: 'product', name: file.metadata.name })}
                resetScroll={false}
                className="flex min-w-0"
              >
                <FileName name={name} />
              </TextLink>
            ) : (
              <FileName name={name} className="text-on-surface-variant" />
            )}
          </span>
          {slash > 0 && (
            <Body size="small" component="span" colorRole="on-surface-variant" title={path} className="block truncate font-mono">
              {path.slice(0, slash)}
            </Body>
          )}
        </div>
      </div>
      <div className="col-span-2 min-w-0 @4xl/files:col-span-1">
        <FileOrigin file={file} />
      </div>
      <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 @4xl/files:contents">
        <span className="flex min-w-0">
          <Button
            variant="text"
            size="xsmall"
            data-file-factory
            onPress={onFactory}
            className="-ml-3 min-w-0 shrink *:min-w-0 *:max-w-full"
            classNames={{ label: 'min-w-0' }}
          >
            <span className="flex min-w-0">
              <FileName name={factory.name} />
              {factory.deleted && <span className="shrink-0 whitespace-pre"> (deleted)</span>}
            </span>
          </Button>
        </span>
        <span data-file-size className="@4xl/files:text-right">
          {size === null ? '' : bytesWords(size)}
        </span>
        <span data-file-state={state} className={STATE_TONES[state]}>
          {STATE_WORDS[state]}
        </span>
      </div>
      <div className="col-start-2 row-start-1 flex min-h-8 justify-end @4xl/files:col-start-6">
        {opens && (
          <IconButton
            variant="standard"
            size="xsmall"
            icon={Download}
            aria-label={`Download ${path}`}
            href={productFileUrl(file)}
            download={name}
          />
        )}
        <RemoveFile file={file} drawn="glyph" onRemoved={onRemoved} />
      </div>
    </Body>
  );
}
