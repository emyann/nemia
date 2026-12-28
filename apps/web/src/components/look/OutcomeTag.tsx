import type { ProposalPhase } from 'objects';
import type { Hue } from 'ui/facts/meaning';
import { PROPOSAL_WORDS } from '@/lib/words';
import { CutTag } from 'ui/parts';
import { MeaningTag } from './MeaningTag';

/** How a phase is drawn where it is more than its hue: its form and its mark. An ink one, with no ground, has a hairline edge. */
const DRAWN: Partial<Record<ProposalPhase, { form: 'filled' | 'ink'; hue: Hue; mark: string }>> = {
  applied: { form: 'filled', hue: 'sage', mark: '✓' },
  declined: { form: 'ink', hue: 'grey', mark: '✕' },
  failed: { form: 'filled', hue: 'failure', mark: '!' },
};

/**
 * A proposal's phase as a cut tag, in the person's word with its whole sentence on hover (`PROPOSAL_WORDS`): applied filled in sage
 * with ✓, declined a hairline with ✕ and no ground, failed filled in the failure hue with !, and every other phase filled in its own hue
 * with no mark. The mark is drawn, not said: the word is what is read.
 * @param props.phase The proposal's phase.
 */
export function OutcomeTag({ phase }: { phase: ProposalPhase }) {
  const words = PROPOSAL_WORDS[phase];
  const drawn = DRAWN[phase] ?? { form: 'filled' as const, hue: words.hue, mark: '' };
  return (
    <CutTag edge={drawn.form === 'ink'}>
      <MeaningTag hue={drawn.hue} form={drawn.form} data-outcome={phase} title={words.title}>
        {drawn.mark && (
          <span aria-hidden="true" className="mr-1">
            {drawn.mark}
          </span>
        )}
        {words.word}
      </MeaningTag>
    </CutTag>
  );
}
