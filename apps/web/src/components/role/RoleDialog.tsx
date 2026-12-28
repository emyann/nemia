import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ComponentProps, ReactNode } from 'react';
import { XIcon } from 'lucide-react';
import { CutFrame, Form } from '@/components/look';
import { Button, Dialog, IconButton, Modal, Title } from 'ui/ds';
import { ACCESS_KEY } from '@/lib/api/roles';
import { CUT_MODAL, CUT_PANEL } from '@/lib/classes';
import { NotWritten } from './RoleBindings';

/** A dialog's one write: whether it is out, why it was refused, what sends it, and what closes the dialog, its refusal forgotten. */
export type RoleWrite<Asked> = { pending: boolean; error: Error | null; send: (asked: Asked) => void; close: () => void };

/**
 * The write a dialog of the Roles page sends: the dialog closes once the page has read what was written, and stays where it is refused.
 * @param write what asks the api.
 * @param onClose what closes the dialog.
 */
export const useRoleWrite = <Asked,>(write: (asked: Asked) => Promise<unknown>, onClose: () => void) => {
  const queryClient = useQueryClient();
  const { isPending, error, mutate, reset } = useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ACCESS_KEY });
      onClose();
    },
  });
  const close = () => {
    reset();
    onClose();
  };
  return { pending: isPending, error, send: (asked: Asked) => mutate(asked), close } satisfies RoleWrite<Asked>;
};

/** The form in a dialog: its fields, why its write was refused (`not` says what did not happen), the verb that sends it, and Cancel. */
export function RoleForm({
  write: { pending, error, close },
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
        beside: (
          <Button variant="outlined" isDisabled={pending} onPress={close}>
            Cancel
          </Button>
        ),
      }}
    />
  );
}

/**
 * A dialog of the Roles page's floating action, which it grows from and shrinks back into: its title and its cross over the form it holds
 * (`children`), in a cut frame that scrolls inside itself where the window is short or narrow. While what the form sent is out
 * (`pending`) nothing closes it.
 */
export function RoleDialog({
  title,
  isOpen,
  pending,
  onClose,
  children,
}: {
  title: string;
  isOpen: boolean;
  pending: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal isOpen={isOpen} isDismissable={!pending} isKeyboardDismissDisabled={pending} onOpenChange={onClose} className={CUT_PANEL}>
      <Dialog title={title} className={CUT_MODAL}>
        <CutFrame size={24} className="w-[560px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                {title}
              </Title>
              <IconButton
                variant="standard"
                size="xsmall"
                icon={XIcon}
                aria-label="Close"
                isDisabled={pending}
                onPress={onClose}
                className="shrink-0"
              />
            </div>
            {children}
          </div>
        </CutFrame>
      </Dialog>
    </Modal>
  );
}
