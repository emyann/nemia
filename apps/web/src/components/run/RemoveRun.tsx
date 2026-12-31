import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { productsFateOf } from 'objects';
import { Body, Button, Title } from 'ui/ds';
import { Refusal } from 'ui/parts';
import { runObjectQuery } from '../../lib/api/run.ts';
import { removeRun } from '../../lib/api/runs.ts';
import { runsMoved } from '@/lib/runWrites';
import { useRunNamespace } from '@/lib/runNamespace';
import { PendingButton } from '@/components/look';
import { sayRemoved } from '@/lib/written';
import { FilesFate } from './FilesFate';

/**
 * Remove, asked once a menu's Remove… was pressed (the run page's, or the one a right-click opens where the run is listed): what goes and
 * what stays, the choice of what becomes of the files its steps produced (`FilesFate`), then Cancel and Remove. Remove deletes the run as
 * the CLI's `delete` does, the list read again while the run's own record is dropped. Cancel, or the removal, closes the surface it is
 * asked in (`onClose`); asked on the run's own page (`leave`), the removal then goes back to Runs. Once removed, the frame's snackbar
 * says so, and which transcripts it left (`sayRemoved`), since the page and the row it was asked on go with the run. A refusal, as of a
 * run another one waits on, is said here in the api's words.
 */
export function RemoveRun({ id, onClose, leave = false }: { id: string; onClose: () => void; leave?: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const namespaceNow = useRunNamespace(id);
  const [fate, setFate] = useState(productsFateOf('Run', null));
  const { data: held } = useQuery(runObjectQuery(id));
  const remove = useMutation({
    mutationFn: () => namespaceNow().then((ns) => removeRun(ns, id, fate)),
    onSuccess: async ({ transcripts }) => {
      onClose();
      sayRemoved(id, transcripts.left);
      if (leave) await navigate({ to: '/runs' });
      queryClient.removeQueries({ queryKey: ['runs', id], exact: true });
      await runsMoved(queryClient);
    },
  });
  return (
    <div data-remove-run={id} className="flex min-w-0 flex-col gap-3">
      <Title size="small" component="h2" className="break-words">{`Remove ${id}`}</Title>
      <Body size="small" component="p" colorRole="on-surface-variant">
        Its record, inputs, logs and transcripts go. Its branches stay.
      </Body>
      <FilesFate
        of="Run"
        held={held?.status.storage?.products}
        fate={fate}
        onChange={(next) => {
          setFate(next);
          remove.reset();
        }}
        isDisabled={remove.isPending}
      />
      {remove.isError && (
        <div role="alert" data-remove-refused>
          <Refusal error={remove.error} not="Not removed" />
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outlined" size="xsmall" onPress={onClose} isDisabled={remove.isPending}>
          Cancel
        </Button>
        <PendingButton pending={remove.isPending} variant="tonal" color="error" size="xsmall" onPress={() => remove.mutate()}>
          {remove.isPending ? 'Removing…' : 'Remove'}
        </PendingButton>
      </div>
    </div>
  );
}
