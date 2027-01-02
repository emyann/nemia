import type { ProposalPhase } from 'objects';
import { Tag } from 'ui/ds';
import type { Hue } from 'ui/facts/meaning';
import { PROPOSAL_WORDS } from '@/lib/words';
import { CutTag } from 'ui/parts';

/** How a phase is drawn where it is more than its hue: its variant and its mark. An ink one, with no ground, has a hairline edge. */
const DRAWN: Partial<Record<ProposalPhase, { variant: 'filled' | 'ink'; hue: Hue; mark: string }>> = {
  applied: { variant: 'filled', hue: 'sage', mark: '✓' },
  declined: { variant: 'ink', hue: 'grey', mark: '✕' },
  failed: { variant: 'filled', hue: 'failure', mark: '!' },
};

/**
 * A proposal's phase as a cut tag, in the person's word with its whole sentence on hover (`PROPOSAL_WORDS`): applied filled in sage
 * with ✓, declined a hairline with ✕ and no ground, failed filled in the failure hue with !, and every other phase filled in its own hue
 * with no mark. The mark is drawn, not said: the word is what is read.
 * @param props.phase The proposal's phase.
 */
export function OutcomeTag({ phase }: { phase: ProposalPhase }) {
  const words = PROPOSAL_WORDS[phase];
  const drawn = DRAWN[phase] ?? { variant: 'filled' as const, hue: words.hue, mark: '' };
  return (
    <CutTag edge={drawn.variant === 'ink'}>
      <Tag color={drawn.hue} variant={drawn.variant} data-outcome={phase} title={words.title}>
        {drawn.mark && (
          <span aria-hidden="true" className="mr-1">
            {drawn.mark}
          </span>
        )}
        {words.word}
      </Tag>
    </CutTag>
  );
}
