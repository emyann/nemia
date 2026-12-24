import { useEffect } from 'react';
import { Refusal } from '@/components/gate/Ask';
import { Moving, MovingGroup, PendingLine } from '@/components/look';
import { Body, Button, SideSheet } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import type { AddOnOfferOf } from '../../../contracts/add-on-offer.contract';
import { AddOnsOffer, PlanOffer, UpgradePlanView } from '../factory/template/UpgradePreview';
import { usePreviewed } from '../factory/template/usePreviewed';

/** The sheet stands at the window's right, as the frame's: the kit's 360 pixel floor is lifted so a phone's width holds it. */
const AT_THE_RIGHT = 'ml-auto min-w-0';

/** What an offer is called: the sheet's title and the press's label. */
const WORDS = {
  add: { label: 'Add', title: (addOn: string, factory: string) => `Add ${addOn} to ${factory}` },
  remove: { label: 'Remove', title: (addOn: string, factory: string) => `Remove ${addOn} from ${factory}` },
} as const;

/**
 * The sheet that previews and files an add-on's attach or detach for one factory. It asks the api's dry run when it opens, waits for
 * the whole plan, draws it with the plan's view and offers the press that files it with the plan's digest. Where the factory's other
 * add-ons must move too, it names them, and one press previews the same change with them. The board decides nothing: any other refusal
 * shows the api's words. Filed, it closes once the factories are read again, and the factory's row says it is being applied. The add-ons
 * to move and the plan each rise in once, and fade as they go; under reduced motion each is drawn at once.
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
  const words = WORDS[offer.kind];
  const { line, preview, reading, moving, refused, plan, addOns, previewWithThem, file, filed } = usePreviewed(factory, onClose);
  useEffect(() => preview({ ask: offer.ask, moving: false }), [preview, offer.ask]);
  return (
    <SideSheet variant="modal" title={words.title(addOn, factory)} isOpen onClose={onClose} className={AT_THE_RIGHT}>
      <div className="flex min-w-0 flex-col gap-4" data-add-on-sheet>
        <Body size="small" component="p" className="text-on-surface-variant" data-add-on-note>
          Adding or removing it files a change you approve. Runs already started keep what they have.
        </Body>
        {reading && (
          <div data-add-on-reading>
            <PendingLine at="now">Reading what it changes</PendingLine>
          </div>
        )}
        {refused !== null && (
          <div ref={line} tabIndex={-1} className={focusRing()}>
            <Refusal error={refused} not="Not previewed" />
          </div>
        )}
        {filed.isError && <Refusal error={filed.error} not="Not filed" />}
        <MovingGroup>
          {addOns !== null && (
            <Moving key="moves" moved="card" className="min-w-0">
              <AddOnsOffer addOns={addOns} pending={moving} press={previewWithThem} />
            </Moving>
          )}
          {plan !== null && (
            <Moving key="plan" moved="card" className="flex min-w-0 flex-col gap-4">
              <UpgradePlanView plan={plan} versions={line} />
              <div className="flex flex-wrap items-end justify-between gap-3">
                <PlanOffer plan={plan} press={file} pending={filed.isPending} label={words.label} />
                <Button variant="outlined" onPress={onClose}>
                  Cancel
                </Button>
              </div>
            </Moving>
          )}
        </MovingGroup>
      </div>
    </SideSheet>
  );
}
