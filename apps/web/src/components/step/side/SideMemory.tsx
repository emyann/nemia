import { LimitBar } from '@/components/look';
import { Body, Label } from '@/components/ui/ds';
import { NEAR_SAID, coresSaid, memoryOf, type Holding } from '@/lib/inUse';
import { ink } from '@/lib/meaning';
import { memoryWord } from '@/lib/queued';
import { cn } from '@/lib/utils';

/** A figure's name, in the column the step's spend is named in. */
const NAME = 'w-24 uppercase';

/**
 * The memory of a step, under its spend: what its session holds now, or its peak once it ended, on a bar against its limit, and
 * what it asked in words; its CPU under it while it is at work. Nothing where nothing was measured.
 * @param props.step The step.
 */
export function SideMemory({ step }: { step: Holding }) {
  const memory = memoryOf(step);
  if (!memory) return null;
  const label = memory.live ? 'Memory' : 'Peak memory';
  const said = `${memoryWord(memory.value)}${memory.limit === null ? '' : ` of ${memoryWord(memory.limit)}`}`;
  return (
    <div
      data-side-memory={memory.near ? 'near' : memory.live ? 'live' : 'peak'}
      className="flex flex-col gap-2 border-t border-outline-variant pt-3"
    >
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <Label size="small" component="span" colorRole="on-surface-variant" className={NAME}>
          {label}
        </Label>
        <Body size="medium" component="span" className={cn('font-mono', memory.near && ink.failure)}>
          {said}
        </Body>
        {memory.asked !== null && (
          <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
            asked {memoryWord(memory.asked)}
          </Body>
        )}
      </div>
      {memory.limit !== null && (
        <LimitBar value={memory.value} limit={Math.round(memory.limit)} label={label} said={said} near={memory.near} />
      )}
      {memory.near && (
        <Body size="small" className={ink.failure}>
          {NEAR_SAID}
        </Body>
      )}
      {memory.cores !== null && (
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <Label size="small" component="span" colorRole="on-surface-variant" className={NAME}>
            CPU
          </Label>
          <Body size="medium" component="span" className="font-mono">
            {coresSaid(memory.cores)}
          </Body>
        </div>
      )}
    </div>
  );
}
