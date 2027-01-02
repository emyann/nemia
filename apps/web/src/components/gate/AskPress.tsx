import type { ReactNode } from 'react';
import { Button } from 'ui/ds';
import { CutPress, InDeck } from '@/components/look';

/**
 * What sends an answer's form, which asks a step's next try: `Asking…` while it is out, which takes no second press. Under the fields on
 * a page; in the board's dialog it is the deck's one filled press, outside the form, which it names.
 * @param props.form The id of the form it sends.
 * @param props.pending Whether the ask is out.
 * @param props.held Whether it waits on a field.
 * @param props.why What it waits on, said on its hover.
 * @param props.quiet Whether the dialog's filled press is another's, a fix's.
 * @param props.aside What is said beside it: whose decision the answer is.
 * @param props.children Its words.
 */
export function AskPress({
  form,
  pending,
  held,
  why,
  quiet = false,
  aside,
  children,
}: {
  form: string;
  pending: boolean;
  held: boolean;
  why?: string | undefined;
  quiet?: boolean;
  aside?: ReactNode;
  children: string;
}) {
  const words = pending ? 'Asking…' : children;
  return (
    <InDeck aside={aside}>
      {(inDeck) => (
        <>
          <span title={why} className="inline-flex">
            {inDeck && !quiet ? (
              <CutPress form={form} type="submit" pending={pending} isDisabled={held}>
                {words}
              </CutPress>
            ) : (
              <Button form={form} isLoading={pending} variant="outlined" type="submit" isDisabled={held}>
                {words}
              </Button>
            )}
          </span>
          {!inDeck && aside}
        </>
      )}
    </InDeck>
  );
}
