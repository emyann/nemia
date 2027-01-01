/** The dialog a form or a question of a factory's settings stands in: its title and Close over what it asks. */
import { XIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton, ModalDialog, Title } from 'ui/ds';
import { CutFrame } from '@/components/look';
import { CUT_MODAL } from '@/lib/classes';

/**
 * The dialog, which scrolls inside itself where the window is short.
 * @param props.title What is asked, in a few words.
 * @param props.isOpen Whether it is open.
 * @param props.onClose Called to close it.
 * @param props.children The form or the question.
 */
export function FormBox({
  title,
  isOpen,
  onClose,
  children,
}: {
  title: string;
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title={title} className={CUT_MODAL}>
      <CutFrame size={24} className="w-[560px] max-w-full">
        <div data-form-box className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-center justify-between gap-4">
            <Title size="medium" component="h2" className="m-0 min-w-0 break-words">
              {title}
            </Title>
            <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />
          </div>
          {children}
        </div>
      </CutFrame>
    </ModalDialog>
  );
}
