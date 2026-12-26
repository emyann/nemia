/**
 * One upgrade of a factory, previewed then filed: the plan the api's dry run last answered, or the refusal of a preview or a filing, each
 * kept with the ask it answers, so the filing sends exactly what was previewed and a way out asks the rest again. The Template tab's
 * upgrade and the Library's Add and Remove are each drawn over it.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FactoryUpgradePlan, FactoryUpgradeWrite } from 'objects';
import { fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import { refusalOf } from '@/lib/refusal';
import { upgradePicked, upgradeRemade } from '@/lib/upgradeAgain';

/** What a preview asks, and whether a way out of a refusal asked it, whose press goes with the refusal. */
type Asked = { ask: FactoryUpgradeWrite; pressed: boolean };

/** What was last refused, a preview or a filing, with the ask it answers. */
export type Refused = { ask: FactoryUpgradeWrite; of: 'preview' | 'filing'; error: Error };

/**
 * The preview and the filing of an upgrade of `factory`. A refused filing drops the plan, so the person previews again. A way out pressed
 * previews the refused ask with what it changes; the refusal stays drawn until that is answered, and what takes its place then takes the
 * focus of the press that went: it is given `line`.
 * @param factory The factory's name.
 * @param onFiled Called once the upgrade is filed and the factories are read again; the plan goes where none is given.
 */
export function usePreviewed(factory: string, onFiled?: () => void) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<{ ask: FactoryUpgradeWrite; plan: FactoryUpgradePlan } | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [arrived, setArrived] = useState(0);
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arrived > 0) line.current?.focus();
  }, [arrived]);
  const preview = useMutation({
    mutationFn: (asked: Asked) => previewUpgrade(factory, asked.ask),
    onMutate: (asked) => {
      if (!asked.pressed) setRefused(null);
    },
    onSuccess: (plan, { ask }) => {
      setRefused(null);
      setAnswer({ ask, plan });
    },
    onError: (error, { ask }) => {
      setAnswer(null);
      setRefused({ ask, of: 'preview', error });
    },
    onSettled: (_plan, _error, asked) => {
      if (asked.pressed) setArrived((n) => n + 1);
    },
  });
  const filed = useMutation({
    mutationFn: (asked: { ask: FactoryUpgradeWrite; plan: string }) => fileUpgrade(factory, { ...asked.ask, plan: asked.plan }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
      if (onFiled === undefined) setAnswer(null);
      else onFiled();
    },
    onError: (error, { ask }) => {
      setAnswer(null);
      setRefused({ ask, of: 'filing', error });
    },
  });
  const pressing = preview.isPending && preview.variables.pressed;
  const refusalNow = ({ ask, of, error }: Refused) => ({
    of,
    refusal: refusalOf(
      error,
      upgradeRemade(ask, (picked) => preview.mutate({ ask: upgradePicked(ask, picked), pressed: true }), pressing),
    ),
  });
  return {
    line,
    preview: preview.mutate,
    reading: preview.isPending && !pressing,
    pressing,
    refused: refused && refusalNow(refused),
    plan: answer?.plan ?? null,
    file: () => {
      if (answer !== null) filed.mutate({ ask: answer.ask, plan: answer.plan.next.digest });
    },
    filing: filed.isPending,
  };
}
