'use client';

import { Maximize2 } from 'lucide-react';
import type { Opens } from '../facts/opens.ts';
import { IconButton, Tooltip, TooltipTrigger } from '../ds/index.ts';

/**
 * Open wide, at the end of the files frame's line: opens the file shown in the viewer's sheet (`ViewerSheet`), which grows out of it.
 * @param props.id The file's id, its path.
 * @param props.link Where it opens (`Opens`).
 */
export function OpenWide({ id, link }: { id: string; link: Opens }) {
  return (
    <TooltipTrigger>
      <IconButton variant="standard" size="small" icon={Maximize2} aria-label="Open wide" data-opens-view={id} {...link} />
      <Tooltip>Open wide</Tooltip>
    </TooltipTrigger>
  );
}
