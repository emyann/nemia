import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/ds';
import { liftHold } from '../../lib/api/runs.ts';
import { runsMoved } from '@/lib/runWrites';
import { useRunNamespace } from '@/lib/runNamespace';
import { Pending } from '@/components/look';

/** What a lift does, said before the second press: the package's `unhold`, as the CLI's `hold <run> --off` runs it. */
const LIFTS = 'It goes on at the next tick, and what its steps asked while it was held is asked again.';

/**
 * The lift, through the api (`DELETE /api/namespaces/:namespace/runs/:id/hold`), in `namespace` where the caller holds it, else the run's
 * own (`useRunNamespace`), and the run read again once it is lifted: its record and the list, each alone
 * (`exact`), as an approval reads them, since a decision is keyed by the state it was read for. The tick says the run moved on the feed
 * once it files what the hold kept back; the board does not wait for that to stop saying the hold.
 */
function useLift(id: string, namespace: string | undefined, onLifted: () => void = () => undefined) {
  const queryClient = useQueryClient();
  const namespaceNow = useRunNamespace(id, namespace);
  return useMutation({
    mutationFn: () => namespaceNow().then((ns) => liftHold(ns, id)),
    onSuccess: async () => {
      onLifted();
      await runsMoved(queryClient, id);
    },
  });
}

/**
 * Lift, asked once a menu's Lift… was pressed (the run page's, or the one a right-click opens where the run is listed): it asks at
 * once, and Lift lifts the hold as the CLI's `hold --off` does. Keep it, or the lift, closes the surface it is asked in (`onClose`). A
 * refusal — a run nobody holds — is shown in the package's words.
 */
export function LiftHold({ id, onClose }: { id: string; onClose: () => void }) {
  const lift = useLift(id, undefined, onClose);
  return (
    <span data-lift className="flex flex-wrap items-center gap-2 pt-1 text-body-small">
      {`Lift the hold on ${id}? ${LIFTS}`}
      <Button
        icon={lift.isPending ? Pending : undefined}
        variant="outlined"
        size="xsmall"
        onPress={() => lift.mutate()}
        isDisabled={lift.isPending}
      >
        {lift.isPending ? 'Lifting…' : 'Lift'}
      </Button>
      <Button
        variant="outlined"
        size="xsmall"
        onPress={() => {
          lift.reset();
          onClose();
        }}
        isDisabled={lift.isPending}
      >
        Keep it
      </Button>
      {lift.isError && (
        <span role="alert" data-lift-refused className="basis-full font-mono whitespace-pre-wrap break-words text-failure">
          {lift.error.message}
        </span>
      )}
    </span>
  );
}
