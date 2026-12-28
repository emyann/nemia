import { Maximize2 } from 'lucide-react';
import { linked, type Opens } from '@/lib/useViewer';
import { IconButton, Tooltip, TooltipTrigger } from '@/components/ui/ds';

/**
 * Open wide, at the end of the files frame's line: opens the file shown in the viewer's sheet (`ViewerSheet`), which grows out of it.
 * @param props.id The file's id, its path.
 * @param props.link Where it opens (`useViewer`).
 */
export function OpenWide({ id, link }: { id: string; link: Opens }) {
  return (
    <TooltipTrigger>
      <IconButton variant="standard" size="small" icon={Maximize2} aria-label="Open wide" data-opens-view={id} {...linked(link)} />
      <Tooltip>Open wide</Tooltip>
    </TooltipTrigger>
  );
}
