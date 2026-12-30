/**
 * A whole view, drawn from plain state alone: what a surface with no router and no read of its own hands it is data that passes through
 * JSON, so a page a server draws can give it. It is read, never answered; a surface that answers draws `ViewNode` with a context.
 */
'use client';

import { readContextOf, type ViewPlain } from '../facts/viewContext.ts';
import type { View } from '../facts/viewParts.ts';
import { MovingRoot } from './Moving.tsx';
import { ViewNode } from './ViewNode.tsx';

/**
 * The view, in a container of its own, which its parts lay themselves out by.
 * @param props.view The view's nodes.
 * @param props.plain How it stands, and what it reads.
 */
export function WholeView({ view, plain }: { view: View; plain: ViewPlain }) {
  return (
    <MovingRoot>
      <div className="@container/view min-w-0">
        <ViewNode view={view} at={view.root} context={readContextOf(plain)} />
      </div>
    </MovingRoot>
  );
}
