import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, type ComponentProps } from 'react';
import { Form } from '@/components/look';
import { ACCESS_KEY } from '@/lib/api/roles';
import { NotWritten } from './RoleBindings';

/**
 * A dialog's one write: whether it is out, which it stays until the dialog has gone, so that the form is not judged against what it wrote;
 * why it was refused; what sends it; what closes the dialog; and what forgets the write.
 */
export type RoleWrite<Asked> = {
  pending: boolean;
  error: Error | null;
  send: (asked: Asked) => void;
  close: () => void;
  forget: () => void;
};

/**
 * The write a dialog of the Roles page sends: the dialog closes once the page has read what was written, and stays where it is refused.
 * @param write what asks the api.
 * @param onClose what closes the dialog.
 */
export const useRoleWrite = <Asked,>(write: (asked: Asked) => Promise<unknown>, onClose: () => void) => {
  const queryClient = useQueryClient();
  const { isPending, isSuccess, error, mutate, reset } = useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ACCESS_KEY });
      onClose();
    },
  });
  return {
    pending: isPending || isSuccess,
    error,
    send: (asked: Asked) => mutate(asked),
    close: onClose,
    forget: reset,
  } satisfies RoleWrite<Asked>;
};

/**
 * The form in a dialog: its fields, why its write was refused (`not` says what did not happen), the verb that sends it, and Cancel. Its
 * write is forgotten as it goes, so the dialog opens afresh.
 */
export function RoleForm({
  write: { pending, error, close, forget },
  not,
  verb,
  isDisabled,
  onSend,
  ...form
}: Omit<ComponentProps<typeof Form>, 'refusal' | 'action'> & {
  write: Omit<RoleWrite<never>, 'send'>;
  not: string;
  verb: string;
  isDisabled: boolean;
  onSend: () => void;
}) {
  useEffect(() => forget, [forget]);
  return (
    <Form
      {...form}
      refusal={error && <NotWritten error={error} not={not} />}
      action={{
        label: verb,
        onSend: () => {
          if (!isDisabled && !pending) onSend();
        },
        pending,
        isDisabled,
        onCancel: close,
      }}
    />
  );
}
