/**
 * What a person can do to a whole run, behind one button in its header: Remove (a try), Hold or Lift (a hold standing), Prune (a run
 * over that holds something on disk) and Edit labels…, each asking its own question once pressed, and a link to the card the run was
 * started from. The list is `runActionsOf`, which the menu a right-click opens where the run is listed reads too (`RunActions`), each
 * action asking there the same question (`RunQuestion`) in the same popover (`QuestionPopover`).
 */
import { useRef, useState, type RefObject } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Ellipsis } from 'lucide-react';
import type { AskedAction } from '../../../contracts/run-actions.contract';
import { Button, Menu, Popover } from 'ui/ds';
import type { RunView } from '@/lib/api/judged';
import { labelRun } from '@/lib/api/labels';
import { runObjectQuery } from '@/lib/api/run';
import { namespaceOf } from '@/lib/factories';
import { runActionsOf } from '@/lib/runActions';
import { runsMoved } from '@/lib/runWrites';
import type { RunDetail } from '@/lib/runView';
import { Labels } from '../field/Labels';
import { HoldQuestion } from './HoldRun';
import { LiftHold } from './LiftHold';
import { PruneQuestion } from './PruneRun';
import { RemoveRun } from './RemoveRun';

/** The name each question's surface is given, wherever it is asked. */
const ASKED: Record<AskedAction, (id: string) => string> = {
  remove: (id) => `Remove ${id}`,
  lift: (id) => `Lift the hold on ${id}`,
  hold: (id) => `Hold ${id}`,
  prune: (id) => `Prune ${id}`,
  labels: (id) => `Labels of ${id}`,
};

/**
 * The run's menu: one button opening the kit's `Menu` of the run's actions (`runActionsOf`), by a press or the keyboard, each item, once
 * pressed and the menu closed, asking its question in a popover beside the button; the card's item is a link. A removal asked here
 * goes back to Runs, the run's page being gone.
 */
export function RunMenu({ run }: { run: RunDetail }) {
  const button = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [asked, setAsked] = useState<AskedAction | null>(null);
  const actions = runActionsOf(run);
  return (
    <>
      <Menu
        placement="bottom end"
        offset={6}
        triggerButton={
          <Button
            ref={button}
            variant="outlined"
            size="xsmall"
            icon={Ellipsis}
            data-run-menu={actions.map((action) => action.key).join(' ')}
            aria-label={`Actions on ${run.id}`}
          >
            Actions
          </Button>
        }
        items={actions.map((action) =>
          action.key === 'card'
            ? {
                id: action.key,
                label: action.label,
                href: router.buildLocation({ to: '/inbox/$name', params: { name: action.card } }).href,
              }
            : { id: action.key, label: action.label, onAction: () => setAsked(action.key) },
        )}
      />
      <QuestionPopover anchor={button} asked={asked ? { run, action: asked } : null} onClose={() => setAsked(null)} leave />
    </>
  );
}

/**
 * The popover an action's question is asked in, once its press in a menu was made, beside `anchor` (the menu's button, the listed run's
 * row or card), named as the action (`ASKED`): `asked` is the run and the action, null while none is; `onClose` closes it, on Escape, a
 * press outside, Keep it, Cancel, Close, or the write done; `leave` sends a removal back to Runs, asked on the run's own page. It keeps
 * the last question asked, its name with it, while it rolls up: `asked` is null by then.
 */
export function QuestionPopover({
  anchor,
  asked,
  onClose,
  leave = false,
}: {
  anchor: RefObject<Element | null>;
  asked: { run: RunView; action: AskedAction } | null;
  onClose: () => void;
  leave?: boolean;
}) {
  const [last, setLast] = useState(asked);
  if (asked && asked !== last) setLast(asked);
  return (
    <Popover
      triggerRef={anchor}
      isOpen={asked !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      placement="bottom end"
      aria-label={last ? ASKED[last.action](last.run.id) : 'Actions on the run'}
      className="max-h-[inherit] w-[min(24rem,calc(100vw-2rem))] space-y-3 overflow-y-auto"
    >
      {last && <RunQuestion run={last.run} action={last.action} onClose={onClose} leave={leave} />}
    </Popover>
  );
}

/**
 * The question an action asks once its press in a menu was made: Remove its files' fate, Lift its second press with Keep it, Hold its form,
 * Prune its choice and its second press, Edit labels… its editor and a Done. `onClose` closes the surface it is asked in, on Keep it,
 * Cancel or Close, and once the write is done; each write reads the run and the lists again (`runsMoved`). `leave` sends a removal back to
 * Runs.
 */
export function RunQuestion({
  run,
  action,
  onClose,
  leave = false,
}: {
  run: RunView;
  action: AskedAction;
  onClose: () => void;
  leave?: boolean;
}) {
  if (action === 'labels') return <LabelsQuestion run={run} onClose={onClose} />;
  if (action === 'remove') return <RemoveRun id={run.id} onClose={onClose} leave={leave} />;
  if (action === 'lift') return <LiftHold id={run.id} onClose={onClose} />;
  if (action === 'hold') return <HoldQuestion run={run} onClose={onClose} />;
  return <PruneQuestion run={run} onClose={onClose} />;
}

/**
 * The labels question: the run's labels, edited (`Labels`), each Add and Remove its own write, then a Done that closes it. The labels are
 * the run's object's, read live (the run page's own cache entry), so a chip added shows where the run was handed over as a snapshot; an
 * edit reads the run and every list it is on again (`runsMoved`).
 */
function LabelsQuestion({ run, onClose }: { run: RunView; onClose: () => void }) {
  const queryClient = useQueryClient();
  const live = useQuery(runObjectQuery(run.id)).data?.metadata.labels;
  const labels = live ?? run.labels;
  const edit = (edits: readonly string[]) =>
    labelRun(namespaceOf(run.labels.factory), run.id, edits).then(() => runsMoved(queryClient, run.id));
  return (
    <>
      <Labels labels={labels} edit={edit} />
      <Button variant="outlined" size="xsmall" onPress={onClose}>
        Done
      </Button>
    </>
  );
}
