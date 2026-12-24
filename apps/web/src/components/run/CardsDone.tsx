import type { StepView } from '@/lib/runView';
import { CARD_ACT_WORDS, cardActsText } from '@/lib/cardActs';
import { PROPOSAL_ACT_WORDS } from '@/lib/proposalActs';
import { Body } from '@/components/ui/ds';

type Sent = Extract<NonNullable<StepView['sent']>, { cards: unknown }>;

/** The cards a card node acted on: how many it changed and left, then each card's name beside what became of it, wrapping where narrow. */
export function CardsDone({ cards, proposals = [] }: { cards: Sent['cards']; proposals?: NonNullable<Sent['proposals']> }) {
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
            title={`${c.card}: ${CARD_ACT_WORDS[c.act].words}${c.message === undefined ? '' : ` — ${c.message}`}`}
          >
            <span className="min-w-0 truncate">{c.card}</span>
            <span className="text-on-surface-variant">{CARD_ACT_WORDS[c.act].words}</span>
          </Body>
        ))}
      </ul>
      {proposals.length > 0 && (
        <ul className="space-y-1" data-result-proposals>
          {proposals.map((p) => (
            <Body
              key={p.item}
              component="li"
              size="small"
              className="flex min-w-0 flex-wrap gap-x-2 font-mono"
              title={`${p.item}: ${PROPOSAL_ACT_WORDS[p.act]}${p.message === null ? '' : ` — ${p.message}`}`}
            >
              <span className="min-w-0 truncate">{p.proposal ?? p.item}</span>
              <span className="text-on-surface-variant">{PROPOSAL_ACT_WORDS[p.act]}</span>
            </Body>
          ))}
        </ul>
      )}
    </div>
  );
}
