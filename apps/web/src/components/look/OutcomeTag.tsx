import type { ProposalPhase } from 'objects';
import type { Hue } from '@/lib/meaning';
import { PROPOSAL_WORDS } from '@/lib/words';
import { CutTag } from './CutTag';
import { MeaningTag } from './MeaningTag';

/** How a phase is drawn where it is more than its hue: its form, its mark, and whether its outline is dashed. */
const DRAWN: Partial<Record<ProposalPhase, { form: 'filled' | 'ink'; hue: Hue; mark: string; dashed: boolean }>> = {
  applied: { form: 'filled', hue: 'sage', mark: '✓', dashed: false },
  declined: { form: 'ink', hue: 'grey', mark: '✕', dashed: true },
  failed: { form: 'filled', hue: 'failure', mark: '!', dashed: false },
};

/**
 * A proposal's phase as a cut tag, in the person's word with its whole sentence on hover (`PROPOSAL_WORDS`): applied filled in sage
 * with ✓, declined an outline of dashes with ✕ and no ground, drawn along the whole cut beside the clip, failed filled in the failure
 * hue with !, and every other phase filled in its own hue with no mark. The mark is drawn, not said: the word is what is read.
 * @param props.phase The proposal's phase.
 */
export function OutcomeTag({ phase }: { phase: ProposalPhase }) {
  const words = PROPOSAL_WORDS[phase];
  const drawn = DRAWN[phase] ?? { form: 'filled' as const, hue: words.hue, mark: '', dashed: false };
  return (
    <CutTag edge={drawn.dashed ? 'dashed' : false}>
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
