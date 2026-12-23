/**
 * A workflow's cost line, on its page in a factory that offers it: the line now set (or that none is), an amount field with Save, and
 * Clear while a line is set. Each write goes through the api (`setCostLine`, `clearCostLine`) and reads the factories again, so the page
 * shows the new line; a refusal is shown in the api's words. A run keeps the line its workflow had when it started. While
 * a write is out its press waits, in its own word.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PendingButton } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { clearCostLine, factoriesQuery, setCostLine } from '@/lib/api/factories';
import { budgetWord } from '@/lib/money';
import { AmountField } from '../field/AmountField';

/** What a person asks of the line: set to an amount, or taken off. */
type Change = { kind: 'save'; usd: number } | { kind: 'clear' };

/** What a change did, said once it is done, and what a refusal of it is headed with. */
const SAID: Record<Change['kind'], { done: string; refused: string }> = {
  save: { done: 'Saved. New runs keep this line.', refused: 'Not saved' },
  clear: { done: 'Cleared. New runs have no line.', refused: 'Not cleared' },
};

/**
 * The cost line of `workflow` in `factory`, marked `data-workflow-cost-line` with the workflow's name.
 * @param props.factory The named factory whose `costLines` the line is written in.
 * @param props.workflow The workflow's folder name, which keys its line.
 * @param props.usd The line now set, in dollars, or null where none is.
 */
export function WorkflowCostLine({ factory, workflow, usd }: { factory: string; workflow: string; usd: number | null }) {
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (asked: Change) => (asked.kind === 'save' ? setCostLine(factory, workflow, asked.usd) : clearCostLine(factory, workflow)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: factoriesQuery.queryKey, exact: true }),
  });
  const ask = (asked: Change) => {
    change.reset();
    change.mutate(asked);
  };
  const said = change.variables ? SAID[change.variables.kind] : null;
  return (
    <div data-workflow-cost-line={workflow} className="space-y-2">
      <Body size="small" component="div" className="space-y-2">
        {usd === null ? (
          <p data-cost-line-said="none" className="text-on-surface-variant">
            None set
          </p>
        ) : (
          <p data-cost-line-said={usd} className="font-mono">
            {budgetWord(usd)}
          </p>
        )}
        <p className="text-on-surface-variant">Per run, all tries. Started runs keep theirs.</p>
      </Body>
      <CostLineForm
        key={usd ?? ''}
        workflow={workflow}
        usd={usd}
        pending={change.isPending}
        asking={change.variables?.kind}
        onChange={ask}
      />
      {change.isSuccess && said && (
        <Body size="small" component="p" data-cost-line-done className="text-on-surface-variant">
          {said.done}
        </Body>
      )}
      {change.error && said && (
        <Body size="small" component="p" role="alert" data-cost-line-refused className="break-words text-failure">
          {said.refused}: {change.error.message}
        </Body>
      )}
    </div>
  );
}

/**
 * The amount field of the line, in dollars to the cent: Save while it holds an amount above zero other than the line, as it is typed,
 * and Clear while a line is set. While a write is out the one asked waits, in its own word, and the other is off.
 */
function CostLineForm({
  workflow,
  usd,
  pending,
  asking,
  onChange,
}: {
  workflow: string;
  usd: number | null;
  pending: boolean;
  asking: Change['kind'] | undefined;
  onChange: (change: Change) => void;
}) {
  const [draft, setDraft] = useState(usd);
  const typed = draft !== null && draft > 0 ? draft : null;
  const savable = typed !== null && typed !== usd;
  return (
    <form
      aria-label={`Cost line of ${workflow}`}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (savable && !pending) onChange({ kind: 'save', usd: typed });
      }}
    >
      <AmountField
        aria-label={`Cost line of ${workflow}, in dollars`}
        placeholder="$80"
        value={draft}
        onAmount={setDraft}
        className="max-w-36 min-w-0 grow basis-28"
        inputClassName="font-mono"
      />
      <PendingButton type="submit" variant="outlined" pending={pending && asking === 'save'} isDisabled={pending || !savable}>
        {pending && asking === 'save' ? 'Saving…' : 'Save'}
      </PendingButton>
      {usd !== null && (
        <PendingButton
          variant="outlined"
          pending={pending && asking === 'clear'}
          isDisabled={pending}
          onPress={() => onChange({ kind: 'clear' })}
        >
          {pending && asking === 'clear' ? 'Clearing…' : 'Clear'}
        </PendingButton>
      )}
    </form>
  );
}
