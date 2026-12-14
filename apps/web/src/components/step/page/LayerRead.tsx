import { useState } from 'react';
import { XIcon } from 'lucide-react';
import { Body, Button, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { CutFrame } from '@/components/look';
import { CUT_MODAL } from '@/lib/classes';
import { Markdown } from '../../markdown/Markdown';

/**
 * A Read button that opens one layer's words in the kit's dialog, a cut frame 640 pixels wide, scrolling inside itself. The dialog's open
 * is the kit's own; nothing else moves.
 * @param props.title What the words are, the dialog's title.
 * @param props.about Where they are written and how long, under the title.
 * @param props.text The words, as Markdown.
 */
export function LayerRead({ title, about, text }: { title: string; about: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outlined" size="small" aria-label={`Read ${title}`} onPress={() => setOpen(true)}>
        Read
      </Button>
      <ModalDialog isOpen={open} onClose={() => setOpen(false)} title={title} className={CUT_MODAL}>
        <CutFrame size={24} className="w-[640px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col">
            <div className="flex shrink-0 items-center justify-between gap-4 pt-3 pr-4 pl-4">
              <Title size="medium" component="h2" className="m-0">
                {title}
              </Title>
              <IconButton
                variant="standard"
                size="xsmall"
                icon={XIcon}
                aria-label="Close"
                onPress={() => setOpen(false)}
                className="shrink-0"
              />
            </div>
            <Body size="small" className="shrink-0 px-4 pb-3 font-mono break-all text-on-surface-variant">
              {about}
            </Body>
            <Body size="large" component="div" tabIndex={0} role="region" aria-label={title} className="mb-5 min-h-0 overflow-y-auto px-4">
              <Markdown top>{text}</Markdown>
            </Body>
          </div>
        </CutFrame>
      </ModalDialog>
    </>
  );
}
