import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2, X } from 'lucide-react';
import type { Product } from 'objects';
import { PendingButton } from '@/components/look';
import { Body, Button, GrowSurface, GrowTrigger } from 'ui/ds';
import { Refusal } from 'ui/parts';
import { removeProduct } from '@/lib/api/products';
import { fileRemoved } from '@/lib/fileRemoved';
import { fileActs } from '@/lib/files';

/** What each way of taking a file away is called, drawn as and says. */
const AWAY = {
  remove: { word: 'Remove', icon: Trash2, line: 'Its bytes go for good.' },
  clear: { word: 'Clear', icon: X, line: 'Its bytes are already gone.' },
} as const;

/**
 * Remove, or Clear for a file with nothing behind its line, which grows where it stands into its question; nothing for a file that is taken
 * away neither way (`fileActs`). Cancel or Escape folds it back, the focus on its press. A refusal is said inside it, and it stays. It is
 * not undone, so nothing offers to. Once the file is removed the question folds at once (`flushSync`), before `onRemoved`, which may then
 * put the focus where it goes, and the lists are read again.
 * @param props.file The file, as the list has it.
 * @param props.drawn Whether the press is its glyph, named to a reader, as in a row, or its word.
 * @param props.onRemoved Told the file as it is after.
 */
export function RemoveFile({ file, drawn, onRemoved }: { file: Product; drawn: 'glyph' | 'word'; onRemoved: (after: Product) => void }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeProduct(file),
    onSuccess: (after) => {
      flushSync(() => setAsking(false));
      onRemoved(after);
      return fileRemoved(queryClient, after);
    },
  });
  const { away } = fileActs(file.status);
  if (away === null) return null;
  const { word, icon, line } = AWAY[away];
  const { path } = file.spec;
  const press = { size: 'xsmall', 'aria-label': `${word} ${path}`, 'data-file-away': away } as const;
  return (
    <GrowTrigger
      isOpen={asking}
      onOpenChange={(open) => {
        if (remove.isPending) return;
        if (open) remove.reset();
        setAsking(open);
      }}
    >
      {drawn === 'glyph' ? (
        <Button {...press} variant="text" icon={icon} className="w-8 px-0" />
      ) : (
        <Button {...press} variant="outlined">
          {word}
        </Button>
      )}
      <GrowSurface
        head="title"
        title={`${word} ${path.slice(path.lastIndexOf('/') + 1)}?`}
        placement="bottom end"
        className="w-[min(24rem,calc(100vw-2rem))]"
        classNames={{ title: 'wrap-anywhere', body: 'flex flex-col gap-3' }}
      >
        <Body size="small" component="p" colorRole="on-surface-variant">
          {line}
        </Body>
        {remove.isError && <Refusal error={remove.error} not={away === 'remove' ? 'Not removed' : 'Not cleared'} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outlined" size="xsmall" isDisabled={remove.isPending} slot="close">
            Cancel
          </Button>
          <PendingButton variant="outlined" color="error" size="xsmall" pending={remove.isPending} onPress={() => remove.mutate()}>
            {word}
          </PendingButton>
        </div>
      </GrowSurface>
    </GrowTrigger>
  );
}
