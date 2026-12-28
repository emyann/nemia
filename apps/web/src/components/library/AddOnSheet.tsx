import { useEffect } from 'react';
import { Moving, MovingGroup } from 'ui/parts';
import { PendingLine } from '@/components/look';
import { Body, Button, SideSheet } from 'ui/ds';
import type { AddOnOfferOf } from '../../../contracts/add-on-offer.contract';
import { PlanOffer, UpgradePlanView, UpgradeRefused } from '../factory/template/UpgradePreview';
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
 * the whole plan, draws it with the plan's view and offers the press that files it with the plan's digest. The board decides nothing: a
 * refusal shows the api's words with its ways out, each a press that previews the same change again. Filed, it closes once the factories
 * are read again, and the factory's row says it is being applied. The refusal opens and the plan rises once, and each goes as it is
 * answered; under reduced motion each is drawn at once.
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
  const { line, preview, reading, refused, plan, file, filing } = usePreviewed(factory, onClose);
  useEffect(() => preview({ ask: offer.ask, pressed: false }), [preview, offer.ask]);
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
        <UpgradeRefused factory={factory} refused={refused} line={line} notFiled="Not filed" />
        <MovingGroup>
          {plan !== null && (
            <Moving key="plan" moved="card" className="flex min-w-0 flex-col gap-4">
              <UpgradePlanView plan={plan} versions={line} />
              <div className="flex flex-wrap items-end justify-between gap-3">
                <PlanOffer plan={plan} press={file} pending={filing} label={words.label} />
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
