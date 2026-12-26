import { lazy, Suspense, type ComponentProps } from 'react';
import { Reading, ReadingLines } from '@/components/look';

/** `Blocked`, loaded once a blocker is drawn: a fix's request is worked out of the whole table of commands, which no first page carries. */
const Loaded = lazy(() => import('./Blocked').then((m) => ({ default: m.Blocked })));

/**
 * `Blocked` as a page draws it: its lines held while it loads.
 * @param props.blocker What blocks, as the api serves it.
 * @param props.press Where it is pressed; none for a record.
 */
export const LazyBlocked = ({ blocker, press }: ComponentProps<typeof Loaded>) => (
  <Suspense
    fallback={
      <Reading label="Reading fixes…">
        <ReadingLines widths={['w-3/4', 'w-1/2']} className="gap-2" />
      </Reading>
    }
  >
    <Loaded blocker={blocker} press={press} />
  </Suspense>
);
