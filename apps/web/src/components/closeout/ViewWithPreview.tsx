import type { ComponentProps } from 'react';
import type { FormPreviews } from '@/lib/useViewPreview';
import { SampleBox } from './SampleBox';
import { ViewBox } from './ViewBox';
import { ViewPreview } from './ViewPreview';

/**
 * A view's box with its drawing beside it, or under it where its form has no room for two, and under the last view
 * written the sample both are drawn from: how both forms lay a view out.
 */
export function ViewWithPreview({ previews, ...box }: ComponentProps<typeof ViewBox> & { previews: FormPreviews }) {
  const { viewKey } = box;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid min-w-0 grid-cols-1 gap-4 @3xl/form:grid-cols-2">
        <ViewBox {...box} />
        <ViewPreview use={viewKey === 'view' ? 'closeout' : 'gate'} shown={previews[viewKey]} />
      </div>
      <SampleBox sample={previews.sample} at={viewKey} />
    </div>
  );
}
