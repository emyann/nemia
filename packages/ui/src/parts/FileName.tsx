import { dottedExtensionOf, nameCut } from '../facts/fileForms.ts';
import { cn } from '../ds/utils.ts';

/** The longest name `nameCut` is proved for; a longer one is drawn cut at its end alone. */
const CUT_MOST = 4096;

/**
 * A file's name where there may be too little room for it: cut in its middle, its extension and the six characters before it always
 * whole, the head giving way first with an ellipsis, the full name on hover (`nameCut`, proved by `contracts/file-form.contract.ts`). A
 * reader that cannot see it hears the name once, whole, where the two halves of the cut one would be read as two words. It takes its
 * type and its face from where it stands, so a caller sets mono on the place that holds it.
 * @param props.name The file's name.
 * @param props.className What the caller adds to the name's box.
 */
export function FileName({ name, className }: { name: string; className?: string }) {
  const { head, tail } = name.length > CUT_MOST ? { head: name, tail: '' } : nameCut(name, dottedExtensionOf(name));
  return (
    <span data-file-name title={name} className={cn('inline-flex max-w-full min-w-0', head !== '' && 'relative', className)}>
      {head !== '' && (
        <>
          <span className="sr-only select-none">{name}</span>
          <span aria-hidden className="min-w-0 truncate whitespace-pre">
            {head}
          </span>
        </>
      )}
      <span aria-hidden={head !== '' || undefined} className="shrink-0 whitespace-pre">
        {tail}
      </span>
    </span>
  );
}

/**
 * A file on a chip or a link: its name cut in the middle (`FileName`), then its size whole. What holds it may shrink (`min-w-0`), or it
 * is not cut.
 * @param props.name The file's name.
 * @param props.size Its size, in words; none where it is not known.
 */
export function FileLabel({ name, size }: { name: string; size?: string }) {
  return (
    <span className="flex min-w-0 font-mono tracking-normal normal-case">
      <FileName name={name} />
      {size !== undefined && <span className="shrink-0 whitespace-pre">{` · ${size}`}</span>}
    </span>
  );
}
