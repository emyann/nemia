/**
 * One upgrade of a factory, previewed then filed: what the api's dry run last answered, a plan or the add-ons that must move too, each
 * kept with the ask it answers, so the filing sends exactly what was previewed. The Template tab's upgrade and the Library's Add and
 * Remove are each drawn over it.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AddOnToMove, FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { AddOnsToMove, fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import { withMoves } from '@/lib/withMoves';

/** What a preview asks, and whether it was asked from the add-ons to move, whose press goes with them. */
type Asked = { ask: FactoryUpgradeWrite; moving: boolean };

/** What the last preview answered: a plan, or the add-ons that must move too, each kept with the ask it answers. */
type Answer = { ask: FactoryUpgradeWrite } & ({ plan: FactoryUpgradePlan } | { addOns: readonly AddOnToMove[] });

/**
 * The preview and the filing of an upgrade of `factory`. A refused filing drops the plan, so the person previews again. What takes the
 * place of the add-ons to move, once they are previewed, takes the focus of the press that went: it is given `line`.
 * @param factory The factory's name.
 * @param onFiled Called once the upgrade is filed and the factories are read again; the plan goes where none is given.
 */
export function usePreviewed(factory: string, onFiled?: () => void) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [arrived, setArrived] = useState(0);
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arrived > 0) line.current?.focus();
  }, [arrived]);
  const preview = useMutation({
    mutationFn: (asked: Asked) => previewUpgrade(factory, asked.ask),
    onSuccess: (plan, asked) => setAnswer({ ask: asked.ask, plan }),
    onError: (error, asked) => setAnswer(error instanceof AddOnsToMove ? { ask: asked.ask, addOns: error.addOns } : null),
    onSettled: (_plan, _error, asked) => {
      if (asked.moving) setArrived((n) => n + 1);
    },
  });
  const filed = useMutation({
    mutationFn: (write: FactoryUpgradeWrite) => fileUpgrade(factory, write),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
      if (onFiled === undefined) setAnswer(null);
      else onFiled();
    },
    onError: () => setAnswer(null),
  });
  const moving = preview.isPending && preview.variables.moving;
  return {
    line,
    preview: preview.mutate,
    reading: preview.isPending && !moving,
    moving,
    refused: preview.isError && !(preview.error instanceof AddOnsToMove) ? preview.error : null,
    plan: answer !== null && 'plan' in answer ? answer.plan : null,
    addOns: answer !== null && 'addOns' in answer ? answer.addOns : null,
    previewWithThem: () => {
      if (answer !== null && 'addOns' in answer) preview.mutate({ ask: withMoves(answer.ask, answer.addOns), moving: true });
    },
    file: () => {
      if (answer !== null && 'plan' in answer) filed.mutate({ ...answer.ask, plan: answer.plan.next.digest });
    },
    filed,
  };
}
