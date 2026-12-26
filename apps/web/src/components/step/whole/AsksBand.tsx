/** What a step drawn whole asks of a person beside a gate, in the room its form needs; nothing of it drawn, it takes no room. */
import type { RunDetail, StepView } from '@/lib/runView';
import { sentAt } from '@/lib/sent';
import type { StepPartModel } from '@/lib/stepPart';
import { SentAsk } from '../../gate/SentAsk';
import { LazyBlocked } from '../../remedy/LazyBlocked';
import { PartAsks } from '../part/PartAsks';

/**
 * What the step asks of a person that is no gate, its answer sent and not picked up, or what an earlier try was offered.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.part Its part.
 * @param props.asked Whether its gate waits on a person, which is drawn elsewhere.
 */
export function AsksBand({ run, step, part, asked }: { run: RunDetail; step: StepView; part: StepPartModel; asked: boolean }) {
  const sent = sentAt(run, step.name);
  const { asks, offered } = part;
  return (
    <div data-asks-band className="flex max-w-3xl min-w-0 flex-col gap-6 empty:hidden">
      {sent !== null ? <SentAsk sent={sent} /> : asks !== 'none' && !asked && <PartAsks run={run} step={step} asks={asks} size="M" />}
      {offered !== 'none' &&
        offered.map((blocker, at) => (
          // oxlint-disable-next-line react/no-array-index-key -- a record is kept by its place, and never moves
          <LazyBlocked key={at} blocker={blocker} />
        ))}
    </div>
  );
}
