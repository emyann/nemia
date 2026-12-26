import { lazy, Suspense, type ComponentProps } from 'react';
import { Reading, ReadingLines } from '@/components/look';

/** `Blocked`, loaded once a blocker is drawn: a fix's request is worked out of the whole table of commands, which no first page carries. */
const Loaded = lazy(() => import('./Blocked').then((m) => ({ default: m.Blocked })));

/** `Blocked` as a page draws it: its lines held while it loads. */
export const LazyBlocked = (props: ComponentProps<typeof Loaded>) => (
  <Suspense
    fallback={
      <Reading label="Reading fixes…">
        <ReadingLines widths={['w-3/4', 'w-1/2']} className="gap-2" />
      </Reading>
    }
  >
    <Loaded {...props} />
  </Suspense>
);
