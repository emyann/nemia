/**
 * Why a run waits on you, in the lists of what does (the Runs page's side sheet and Home): each thing that blocks one of its steps in
 * its whole words, folded to two lines where they are longer, and the recommended fix by its name alone. The fix is no button: the row's
 * link opens the step, where it is pressed. It lays out by its own width: the fix stands at the reason's right, and under it when narrow.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Body, Button, Disclosure, DisclosurePanel } from '@/components/ui/ds';
import type { WaitBlock } from '@/lib/bell';
import { cn } from '@/lib/utils';

/** Whether the box `ref` holds, clamped to its first lines, cuts its text, read again as its width changes. */
function useCut(text: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setCut(el.scrollHeight > el.clientHeight + 1);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [text]);
  return { ref, cut };
}

/** The words as they were written, their line breaks kept, a word longer than the box broken. */
const WORDS = 'whitespace-pre-wrap wrap-anywhere';

/**
 * One reason: its words, and where they pass two lines the press that unfolds them. The whole words open over the two lines, in one place,
 * so nothing jumps, and they stay in the closed fold, which would close on nothing without them.
 */
function Reason({ message }: { message: string }) {
  const { ref, cut } = useCut(message);
  const [opened, setOpened] = useState(false);
  const open = opened && cut;
  return (
    <div data-reason className="min-w-0 flex-1">
      <Body size="medium" component="div" className="grid grid-cols-1">
        <div ref={ref} data-reason-short className={cn(WORDS, 'line-clamp-2 self-start [grid-area:1/1]', open && 'invisible')}>
          {message}
        </div>
        {cut && (
          <Disclosure isExpanded={open} onExpandedChange={setOpened} data-fold="reason" className="[grid-area:1/1]">
            <DisclosurePanel isUnstyled className={cn(open && 'min-h-[2lh]')} contentClassName={WORDS}>
              {message}
            </DisclosurePanel>
          </Disclosure>
        )}
      </Body>
      {cut && (
        <Button variant="text" size="xsmall" data-reason-more className="mt-1 -ml-3" aria-expanded={open} onPress={() => setOpened(!open)}>
          {open ? 'Show less' : 'Read more'}
        </Button>
      )}
    </div>
  );
}

/**
 * What blocks a run's steps, a reason each with its fix's name; nothing where nothing does.
 * @param props.blocks What blocks, in the order the steps wait (`BellRow.blocks`).
 */
export function WaitReason({ blocks }: { blocks: readonly WaitBlock[] }) {
  if (blocks.length === 0) return null;
  return (
    <div data-wait-reason className="@container/reason min-w-0 space-y-3">
      {blocks.map(({ step, message, fix }, at) => (
        <div
          key={`${step} ${at}`}
          data-blocks={step}
          className="flex flex-col gap-x-6 gap-y-1 @xl/reason:flex-row @xl/reason:items-baseline"
        >
          <Reason message={message} />
          {fix !== null && (
            <Body size="medium" component="p" data-fix className="wrap-anywhere @xl/reason:max-w-1/3">
              <span className="text-on-surface-variant">Fix:</span> {fix}
            </Body>
          )}
        </div>
      ))}
    </div>
  );
}
