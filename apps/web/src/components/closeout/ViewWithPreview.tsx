import type { ComponentProps } from 'react';
import type { PreviewShown } from '@/lib/useViewPreview';
import { ViewBox } from './ViewBox';
import { ViewPreview } from './ViewPreview';

/**
 * A view's box with its drawing beside it, or under it where its form has no room for two: how both forms lay a view out.
 */
export function ViewWithPreview({ shown, ...box }: ComponentProps<typeof ViewBox> & { shown: PreviewShown }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 @3xl/form:grid-cols-2">
      <ViewBox {...box} />
      <ViewPreview use={box.viewKey === 'view' ? 'closeout' : 'gate'} shown={shown} />
    </div>
  );
}
