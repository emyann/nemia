import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FactoryUpgradePlan } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { Pending } from '@/components/look';
import { Body, Button, SideSheet, snackbar } from '@/components/ui/ds';
import { fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import type { AddOnOfferOf } from '../../../contracts/add-on-offer.contract';
import { PlanOffer, UpgradePlanView } from '../factory/template/UpgradePreview';

/** The sheet stands at the window's right, as the frame's: the kit's 360 pixel floor is lifted so a phone's width holds it. */
const AT_THE_RIGHT = 'ml-auto min-w-0 sm:w-[560px]';

/** What an offer is called: the sheet's title, the press's label and what the snackbar says once filed. */
const WORDS = {
  add: { label: 'Add', title: (addOn: string, factory: string) => `Add ${addOn} to ${factory}`, done: 'added' },
  remove: { label: 'Remove', title: (addOn: string, factory: string) => `Remove ${addOn} from ${factory}`, done: 'removed' },
} as const;

/**
 * The sheet that previews and files an add-on's attach or detach for one factory. It asks the api's dry run when it opens, waits for
 * the whole plan, draws it with the plan's view and offers the press that files it with the plan's digest. The board decides nothing:
 * a refusal shows the api's words. Nothing moves but the kit's sheet.
 * @param props.addOn The add-on's name.
 * @param props.factory The factory's name.
 * @param props.offer What the row offered: Add or Remove, and the upgrade it asks.
 * @param props.onClose Closes the sheet.
 */
export function AddOnSheet({
  addOn,
  factory,
  offer,
  onClose,
}: {
  addOn: string;
  factory: string;
  offer: ReturnType<AddOnOfferOf>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const words = WORDS[offer.kind];
  const preview = useMutation({ mutationFn: () => previewUpgrade(factory, offer.ask) });
  const filed = useMutation({
    mutationFn: (plan: FactoryUpgradePlan) => fileUpgrade(factory, { ...offer.ask, plan: plan.next.digest }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
      snackbar(`${factory}: ${addOn} ${words.done}`);
      onClose();
    },
    onError: () => preview.reset(),
  });
  const ask = preview.mutate;
  useEffect(() => ask(), [ask]);
  const plan = preview.data;
  return (
    <SideSheet variant="modal" title={words.title(addOn, factory)} isOpen onClose={onClose} className={AT_THE_RIGHT}>
      <div className="flex min-w-0 flex-col gap-4" data-add-on-sheet>
        <Body size="small" component="p" className="text-on-surface-variant" data-add-on-note>
          Adding or removing it files a change you approve. Runs already started keep what they have.
        </Body>
        {preview.isPending && (
          <div className="flex items-center gap-2" data-add-on-reading>
            <Pending />
            <Body size="medium" component="span">
              Reading what it changes
            </Body>
          </div>
        )}
        {preview.isError && <Refusal error={preview.error} not="Not previewed" />}
        {filed.isError && <Refusal error={filed.error} not="Not filed" />}
        {plan !== undefined && (
          <>
            <UpgradePlanView plan={plan} />
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PlanOffer plan={plan} press={() => filed.mutate(plan)} pending={filed.isPending} label={words.label} />
              <Button variant="outlined" onPress={onClose}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </div>
    </SideSheet>
  );
}
