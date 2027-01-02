import { useQueryClient } from '@tanstack/react-query';
import { Moving, MovingGroup, Refusal as SaidRefusal } from 'ui/parts';
import { Body } from 'ui/ds';
import type { Refusal } from '@/lib/refusal';
import { LazyBlocked } from './LazyBlocked';

/**
 * A write the api refused, under the press that asked it: what was not done, then the api's words, with its ways out to press
 * (`LazyBlocked`) where it gives any. It opens once from its press and folds as it goes; nothing is drawn for no refusal.
 * @param props.refusal What was refused; null for nothing.
 * @param props.not What was not done: `Not started`.
 * @param props.of Which write it was, for a page and a test to tell it by.
 * @param props.namespace The namespace of what was asked, which its commands act in.
 * @param props.onDone Called once a way out went, before the refused call is made again.
 */
export function RefusalBox({
  refusal,
  not,
  of = '',
  namespace,
  onDone,
}: {
  refusal: Refusal | null;
  not: string;
  of?: string;
  namespace: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  return (
    <MovingGroup>
      {refusal !== null && refusal.remedies.length === 0 && (
        <Moving key="said" moved="row" data-refused={of}>
          <SaidRefusal role="alert" data-refused={undefined} error={refusal} not={not} />
        </Moving>
      )}
      {refusal !== null && refusal.remedies.length > 0 && (
        <Moving key="fixes" moved="row" data-refused={of} className="min-w-0 space-y-2 border border-failure px-3 py-3">
          <div role="alert">
            <Body size="medium" className="font-medium text-failure">
              {not}
            </Body>
            <span className="sr-only">{refusal.message}</span>
          </div>
          <LazyBlocked
            key={refusal.message}
            blocker={{ message: refusal.message, remedies: refusal.remedies, pressable: true }}
            press={{
              namespace,
              lead: false,
              stands: () => Promise.resolve(true),
              moved: () => queryClient.invalidateQueries(),
              done: onDone,
              again: refusal.remake,
            }}
          />
        </Moving>
      )}
    </MovingGroup>
  );
}
