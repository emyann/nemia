/**
 * What a step drawn whole reads: its part, the chips it takes and hands out, the view shown of those it offers, its title, and whether its
 * gate waits on a person. The step's page and the panel beside a run each call it, and each keeps which view was asked for in a place of
 * its own.
 */
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import { broughtFacts, broughtPart } from '@/lib/brought';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { answersShown } from '@/lib/gateAnswered';
import { atCurrentTry, type RunDetail, type StepView } from '@/lib/runView';
import { sessionStandIn } from '@/lib/sessionStand';
import { chipHolding, chipShown, chipSought, inChipsOf, nodeChipsOf, outChipsOf, stepTitleOf, type InChip } from '@/lib/stepChips';
import { newsOf } from '@/lib/stepNews';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { useNow } from 'ui/parts';
import { useUnchecked } from '@/lib/useUnchecked';
import { gateCounts } from '../../gate/GateHeld';
import type { PlateChip } from './WholePlate';

/** How many a thing the step takes holds, where the step that made it is read and its chip counts them. */
function countOf(run: RunDetail, { maker, thing }: InChip) {
  const step = run.steps.find((s) => s.name === maker);
  if (step === undefined || !step.read) return null;
  const outs = outChipsOf(step, 'none');
  const held = chipHolding(outs, thing);
  return outs.find((chip) => chip.key === held)?.count ?? null;
}

/**
 * The views of its own the step offers: its full report, who asked for its fields, its instructions, and what its gate asks beside its
 * questions or was answered.
 */
function viewsOf(step: StepView, part: StepPartModel, asked: boolean, answered: boolean) {
  const { said, got, detail } = part;
  const told = got !== 'none' || (detail !== 'none' && (detail.told !== null || detail.layers !== null || Boolean(detail.body)));
  const { files, unread, toDo, changes, budgets } = gateCounts(atCurrentTry(step));
  const gate = answered || (asked && (unread || files + toDo + changes + budgets > 0));
  return { report: said !== 'none', fields: Object.keys(step.closeout?.owners ?? {}).length > 0, told, gate };
}

/**
 * The step `step` of `run`, as it is drawn whole.
 * @param run The run.
 * @param step The step, read.
 * @param asking The chip or view asked for; null for none, and passed over where the step does not offer it.
 * @param given The instant its times are said at, else the clock, read again every 30 seconds.
 */
export function useWhole(run: RunDetail, step: StepView, asking: string | null, given?: Date) {
  const agents = useQuery(agentsQuery);
  const ticking = useNow(30_000);
  const now = given ?? new Date(ticking);
  const part = stepPartOf(run, step.name, now, agents.data, useUnchecked());
  const asked = part.asks !== 'none' && broughtPart(broughtFacts(run, step.name)) === 'gate';
  const ins = inChipsOf(run, step);
  const handed = outChipsOf(step, part.gave);
  const outs = [...nodeChipsOf(run, step), ...handed];
  const answered = answersShown(step).length > 0;
  const views = viewsOf(step, part, asked, answered);
  const outKeys = outs.map((chip) => chip.key);
  const first = outKeys.length === 0 && answered && !asked ? [PAGE_VIEWS.gate] : outKeys;
  const offered = [
    ...ins.map((chip) => chip.key),
    ...outKeys,
    ...(['report', 'fields', 'told', 'gate'] as const).filter((view) => views[view]).map((view) => PAGE_VIEWS[view]),
  ];
  const title = stepTitleOf({
    summary: step.closeout?.summary ?? null,
    message: newsOf(step, part.head),
    session: sessionStandIn(run, step) !== 'none',
  });
  const current = outChipsOf(atCurrentTry(step), 'none');
  return {
    now,
    part,
    asked,
    title,
    ins,
    outs,
    views,
    plate: ins.map((chip) => ({
      key: chip.key,
      name: chip.thing,
      count: countOf(run, chip),
      from: ins.some((other) => other !== chip && other.thing === chip.thing) ? chip.source : null,
    })) satisfies PlateChip[],
    shown: chipShown(chipSought(asking, handed), offered, first),
    chipOf: (field: string | null) => (field === null ? PAGE_VIEWS.gate : (chipHolding(current, field) ?? undefined)),
  };
}
