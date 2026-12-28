import type { ReactNode } from 'react';
import { XIcon } from 'lucide-react';
import { CutFrame } from '@/components/look';
import { Dialog, IconButton, Modal, Title } from '@/components/ui/ds';
import { CUT_MODAL, CUT_PANEL } from '@/lib/classes';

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
