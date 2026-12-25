/**
 * How the join a run waits at stands, at the top of its page: `Joining`, how many of its parts are done, and each part that needs the
 * person, linked to its run, where it is answered. Its frame is yellow where one does. Nothing for a run that waits at no join.
 */
import { joinAt, partsNeeding } from '@/lib/joinSays';
import type { RunDetail } from '@/lib/runView';
import { JOINING_HEAD } from '@/lib/words';
import { Body, Label } from '@/components/ui/ds';
import { CutFrame, JoinCount, PartNeeds } from '../look';

/**
 * The join the run waits at, framed.
 * @param props.run The run, as it says its steps alone.
 */
export function RunJoin({ run }: { run: RunDetail }) {
  const join = run.cancelledAt === null ? joinAt(run) : undefined;
  if (!join) return null;
  const needing = partsNeeding(join);
  return (
    <section aria-label={JOINING_HEAD} data-run-join={needing.length > 0 ? 'yours' : 'waits'}>
      <CutFrame hue={needing.length > 0 ? 'yours' : 'none'} size={24} className="w-full">
        <div className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Label size="large" component="h2">
              {JOINING_HEAD}
            </Label>
            <Body size="medium" component="span">
              <JoinCount join={join} />
            </Body>
          </div>
          {needing.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {needing.map((need) => (
                <Body key={need.part} size="medium" component="li" className="flex min-w-0">
                  <PartNeeds need={need} />
                </Body>
              ))}
            </ul>
          )}
        </div>
      </CutFrame>
    </section>
  );
}
