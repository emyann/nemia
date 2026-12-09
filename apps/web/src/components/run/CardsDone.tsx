import type { StepView } from '@/lib/runView';
import { CARD_ACT_WORDS, cardActsText } from '@/lib/cardActs';
import { Body } from '@/components/ui/ds';

/** The cards a card node acted on: how many it changed and left, then each card's name beside what became of it, wrapping where narrow. */
export function CardsDone({ cards }: { cards: Extract<NonNullable<StepView['sent']>, { cards: unknown }>['cards'] }) {
  return (
    <div data-result-sent={cards.map((c) => c.card).join(' ')} className="space-y-1">
      <Body size="medium">
        <span className="text-on-surface-variant">cards </span>
        {cardActsText(cards)}
      </Body>
      <ul className="space-y-1">
        {cards.map((c) => (
          <Body
            key={c.card}
            component="li"
            size="small"
            className="flex min-w-0 flex-wrap gap-x-2 font-mono"
            title={`${c.card}: ${CARD_ACT_WORDS[c.act].words}`}
          >
            <span className="min-w-0 truncate">{c.card}</span>
            <span className="text-on-surface-variant">{CARD_ACT_WORDS[c.act].words}</span>
          </Body>
        ))}
      </ul>
    </div>
  );
}
