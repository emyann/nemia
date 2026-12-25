import { Body } from '@/components/ui/ds';
import { PartNeeds } from '@/components/look';
import type { InboxEntry } from '@/lib/api/inbox';
import { PART_WORDS } from '@/lib/words';

/**
 * The runs a card sends the person to, a line each: the part's name, or the run's where it is no part, linked to the run that waits.
 * @param props.asks The runs, as the card serves them; nothing is drawn where there is none.
 */
export function CardAsks({ asks = [] }: { asks?: InboxEntry['asks'] }) {
  return asks.map(({ run, part }) => (
    <Body key={run} size="small" data-card-asks={run} className="flex min-w-0">
      <PartNeeds need={{ part: part ?? run, words: PART_WORDS.waits, run }} />
    </Body>
  ));
}
