'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/** Whether a box, clamped to its first lines, cuts its text. */
const cuts = (box: Element) => box.scrollHeight > box.clientHeight + 1;

/**
 * Whether what the box `ref` holds is cut, read again as its width changes: any of the boxes in it marked `data-cut-box`, or itself where
 * none is.
 * @param of What it draws, so the cut is read again once that changes.
 */
export function useCut(of: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => {
      const marked = [...el.querySelectorAll('[data-cut-box]')];
      setCut((marked.length > 0 ? marked : [el]).some(cuts));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [of]);
  return { ref, cut };
}
