import type { Node, NodeProps } from '@xyflow/react';
import { Factory as FactoryIcon, TriangleAlert } from 'lucide-react';
import { Body, Tag } from '@/components/ui/ds';
import { offerOf, runsOf, type FactoryBlock } from '@/lib/factories';

/** A block on the Factories canvas: one factory, as `openBlocks` counts it, and whether the frame's bar shows it (`inspected`). */
export type FactoryFlowNode = Node<FactoryBlock & { inspected: boolean }, 'factory'>;

/** A block's width and height, in the canvas's pixels: every block is drawn the same size, so the grid never overlaps. */
export const BLOCK_SIZE = { width: 288, height: 176 } as const;

/**
 * One factory on the Factories canvas, like an outpost on a map: its name — `default` badged for the default factory — the repositories
 * it works on by their folders' names, what its runs are doing, and the workflows it offers and the steps it hires into. A factory whose
 * file does not read says why instead, in the package's words, in three lines and whole in its `title`. The block is no link: a press on
 * it shows the factory in the frame's bar, and while the bar does it is ringed and marked `data-inspected`; its Runs are a double click
 * away, or the bar's Open.
 */
export function FactoryBlockNode({ data: block }: NodeProps<FactoryFlowNode>) {
  const repos = block.repos.join(', ');
  return (
    <Body
      size="medium"
      component="div"
      data-factory={block.name}
      data-inspected={block.inspected || undefined}
      style={BLOCK_SIZE}
      className={`flex cursor-pointer flex-col gap-2 rounded-xl bg-surface-container-low p-4 text-on-surface shadow-sm ${block.inspected ? 'ring-2 ring-ring' : 'ring-1 ring-on-surface/10 hover:ring-on-surface/30 in-focus-visible:ring-2 in-focus-visible:ring-ring'}`}
    >
      <span className="flex items-center gap-2">
        <FactoryIcon className="size-4 shrink-0 text-on-surface-variant" />
        <Body size="large" component="span" className="truncate font-semibold" title={block.name}>
          {block.name}
        </Body>
        {block.default && <Tag>default</Tag>}
        <Tag data-factory-access={block.access} className="ml-auto">
          Access: {block.access}
        </Tag>
      </span>
      {block.error ? (
        <span className="flex gap-2 text-failure" title={block.error} data-error>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span className="line-clamp-4 break-all">Its file does not read: {block.error}</span>
        </span>
      ) : (
        <>
          <span className="truncate text-on-surface-variant" title={repos}>
            on {repos || 'no volume to work on'}
          </span>
          <span className="mt-auto font-medium" data-runs>
            {runsOf(block)}
          </span>
          <span className="text-on-surface-variant" data-offer>
            {offerOf(block)}
          </span>
        </>
      )}
    </Body>
  );
}
