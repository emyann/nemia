import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The floating layer of the column around: undefined where there is no column, null until the column has drawn it. */
const FloatingLayer = createContext<HTMLElement | null | undefined>(undefined);

/**
 * The floating layer of a page's scrolling column (`DESIGN.md`, *The floating layer*): it draws its `children`, then, last in the
 * column, a strip that sticks to the column's foot, in which the page's `FloatingAction` stands 16 px from its right and bottom edges. It
 * measures from the column and not from the window, so the action clears the machine bar and a docked sheet, and it takes its own height
 * under the page, so the last of the page scrolls clear of the action. Empty, it takes no room. What holds it is the flex column that
 * scrolls.
 */
export function FloatingColumn({ children }: { children: ReactNode }) {
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  return (
    <FloatingLayer value={layer}>
      {children}
      <div
        ref={setLayer}
        data-floating-layer
        className="pointer-events-none sticky bottom-0 z-10 flex shrink-0 justify-end p-4 *:pointer-events-auto empty:hidden"
      />
    </FloatingLayer>
  );
}

/**
 * A page's one floating action, a FAB alone, in the `GrowTrigger` that grows it, or as the kit's `FabMenu` of two actions, given as
 * `children` from anywhere in the page and drawn in the layer of the column around it (`FloatingColumn`); in place where there is none.
 */
export function FloatingAction({ children }: { children: ReactNode }) {
  const layer = useContext(FloatingLayer);
  if (layer === undefined) return children;
  return layer && createPortal(children, layer);
}
