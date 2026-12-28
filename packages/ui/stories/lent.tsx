/** What a surface lends a view's parts, for their stories: a link, the text of a file that is in, and a tick kept in the story. */
import { useState, type ComponentProps } from 'react';
import type { ViewLends } from '../src/facts/viewContext.ts';
import { TEXT_LINK } from '../src/parts/textLink.recipe.ts';
import { OWED_TEXT } from './asked.ts';
import { TEXTS } from './handed.ts';

type Lent<K extends keyof ViewLends> = ComponentProps<NonNullable<ViewLends[K]>>;

/** What a refused tick says. */
export const TICK_REFUSED = 'design is on try 2, and this speaks of try 1. Read the run again.';

const Linked = ({ to, children }: Lent<'Linked'>) => (
  <a href={to.kind === 'Run' ? `/runs/${to.name}` : `/inbox/${to.name}`} className={TEXT_LINK}>
    {children}
  </a>
);

const FileText = ({ file, children }: Lent<'FileText'>) =>
  children(file?.kind === 'text' ? { state: 'in', source: TEXTS.find(([url]) => url === file.src)?.[1] ?? OWED_TEXT } : null);

function Ticking({ met, children }: Lent<'Ticking'>) {
  const [done, setDone] = useState(met);
  return children({ done, onTick: setDone, error: null });
}

/** A tick the surface refuses: the thing falls back to what it was. */
const Refused = ({ met, children }: Lent<'Ticking'>) => {
  const [error, setError] = useState<Error | null>(null);
  return children({ done: met, onTick: () => setError(new Error(TICK_REFUSED)), error });
};

/** What the stories lend, and the same with a tick that is refused. */
export const LENT: ViewLends = { Linked, FileText, Ticking };
export const LENT_REFUSING: ViewLends = { ...LENT, Ticking: Refused };
