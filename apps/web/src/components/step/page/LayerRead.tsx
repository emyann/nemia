import { useState } from 'react';
import { Body, Button } from 'ui/ds';
import { CutDialog } from '@/components/look';
import { Markdown } from 'ui/parts';

/**
 * A Read button that opens one layer's words in the board's dialog, which scrolls in its screen.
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
      <CutDialog
        mark="doc"
        width={640}
        isOpen={open}
        onClose={() => setOpen(false)}
        title={title}
        question={<span className="font-mono break-all">{about}</span>}
      >
        <Body size="large" component="div" tabIndex={0} role="region" aria-label={title}>
          <Markdown top>{text}</Markdown>
        </Body>
      </CutDialog>
    </>
  );
}
