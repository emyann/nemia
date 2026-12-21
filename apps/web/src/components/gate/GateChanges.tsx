/**
 * The changes an applying node behind a gated step will carry out, at its gate: the rows the api says (`step.gate.changes`, objects'
 * `StepGate`), each a yes (checked) until the person unchecks it, and what an approval sends of the unchecked (`declinedOf`). Once the
 * step is approved, the rows say what the approval declined, read only. Nothing moves: a choice changes in place.
 */
import type { StepView } from '../../lib/runView';
import type { Frozen } from '../../lib/frozen';
import { Body, Checkbox, Label } from '@/components/ui/ds';

/** The changes at a gate, each by its node, kind, action and name, with a title and whether the approval declined it. */
export type GateChanges = NonNullable<NonNullable<StepView['gate']>['changes']>;
/** What a person unchecked, by `<node>/<name>`. */
export type Unchecked = ReadonlySet<string>;

/** No change unchecked: every change a yes. */
const NONE: Unchecked = new Set<string>();

/** The key of a change among the rows: its node and its name. */
const keyOf = (c: { node: string; name: string }) => `${c.node}/${c.name}`;

/**
 * What an approval sends of the person's choices: each unchecked change by its node and name, in the gate's order; none where nothing is
 * unchecked, so every change stands as a yes.
 * @param changes The changes the gate lists, none where it lists none.
 * @param unchecked The changes the person unchecked.
 */
export const declinedOf = (changes: Frozen<GateChanges> | null | undefined, unchecked: Unchecked) =>
  (changes ?? []).filter((c) => unchecked.has(keyOf(c))).map(({ node, name }) => ({ node, name }));

/**
 * The rows of a gate's changes: a checkbox each while the step awaits its approval (`onUnchecked` given), the action and the change's title
 * beside it, wrapping where narrow; read only once approved, a declined one said so.
 */
export function GateChangeRows({
  step,
  changes,
  unchecked = NONE,
  onUnchecked,
}: {
  step: string;
  changes: Frozen<GateChanges>;
  unchecked?: Unchecked;
  onUnchecked?: (next: Unchecked) => void;
}) {
  const toggle = (key: string, yes: boolean) => {
    const next = new Set(unchecked);
    if (yes) next.delete(key);
    else next.add(key);
    onUnchecked?.(next);
  };
  return (
    <section
      aria-label={`The changes behind ${step}'s gate`}
      data-gate-changes={onUnchecked ? 'proposed' : 'approved'}
      className="space-y-2 border border-outline-variant p-3"
    >
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {onUnchecked ? 'Changes to make once you approve. Uncheck any you decline.' : 'The changes the approval left'}
      </Label>
      <ul className="space-y-1">
        {changes.map((c) => {
          const key = keyOf(c);
          const yes = onUnchecked ? !unchecked.has(key) : !c.declined;
          const words = (
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-medium">{c.action}</span>
              <span className="max-w-full min-w-0 truncate" title={c.title}>
                {c.title}
              </span>
              <span className="max-w-full min-w-0 truncate font-mono text-on-surface-variant" title={key}>
                {key}
              </span>
            </span>
          );
          return (
            <li key={key} data-change={key} data-yes={yes ? '' : undefined} className="min-w-0">
              {onUnchecked ? (
                <Checkbox className="flex w-full min-w-0" isSelected={yes} onChange={(next) => toggle(key, next)}>
                  {words}
                </Checkbox>
              ) : (
                <Body size="medium" component="div" className={yes ? '' : 'text-on-surface-variant'}>
                  <span className={yes ? '' : 'line-through'}>{words}</span>
                  {!yes && <span className="ml-2">declined</span>}
                </Body>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
