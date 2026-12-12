import { dottedExtensionOf, nameCut } from '@/lib/fileForms';
import { cn } from '@/components/ui/ds/utils';

/** The longest name `nameCut` is proved for; a longer one is drawn cut at its end alone. */
const CUT_MOST = 4096;

/**
 * A file's name where there may be too little room for it: cut in its middle, its extension and the six characters before it always
 * whole, the head giving way first with an ellipsis, the full name on hover (`nameCut`, proved by `contracts/file-form.contract.ts`). It
 * takes its type and its face from where it stands, so a caller sets mono on the place that holds it.
 * @param props.name The file's name.
 * @param props.className What the caller adds to the name's box.
 */
export function FileName({ name, className }: { name: string; className?: string }) {
  const { head, tail } = name.length > CUT_MOST ? { head: name, tail: '' } : nameCut(name, dottedExtensionOf(name));
  return (
    <span data-file-name title={name} className={cn('inline-flex max-w-full min-w-0', className)}>
      <span className="min-w-0 truncate">{head}</span>
      <span className="shrink-0 whitespace-pre">{tail}</span>
    </span>
  );
}
