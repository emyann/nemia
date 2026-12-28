/** What the board lends a view's parts, which ask no router and no api of their own: a link, the read of a text, and a tick. */
import type { ComponentProps } from 'react';
import type { ViewLends } from 'ui/facts/viewContext';
import { TextLink } from '@/components/look';
import { useFileRead } from '@/lib/useFileRead';
import { useTick } from '@/lib/useTick';

type Lent<K extends keyof ViewLends> = ComponentProps<NonNullable<ViewLends[K]>>;

/** A run or a card, by its title. */
const Linked = ({ to, children }: Lent<'Linked'>) =>
  to.kind === 'Run' ? (
    <TextLink to="/runs/$runId" params={{ runId: to.name }}>
      {children}
    </TextLink>
  ) : (
    <TextLink to="/inbox/$name" params={{ name: to.name }}>
      {children}
    </TextLink>
  );

/** The text of a file, read through the api and kept with the board's other reads. */
const FileText = ({ file, children }: Lent<'FileText'>) => children(useFileRead(file));

/** A tick, which shows what was pressed while it is on its way and falls back where the api refuses it. */
function Ticking({ met, children, ...at }: Lent<'Ticking'>) {
  const tick = useTick(at);
  return children({ done: tick.isPending ? tick.variables : met, onTick: (done) => tick.mutate(done), error: tick.error });
}

/** What the board lends. */
export const VIEW_LENDS: ViewLends = { Linked, FileText, Ticking };
