/**
 * Whether one of sdlc's janitor's skill cards may be filed (`packages/templates/sdlc/workflows/janitor/skill-cards.ts`, read by
 * `cards.ts check` and `cards.ts file`): `skillCardVerdict`, a card that suggests a new skill (`new-skill`) or retiring one
 * (`retire-skill`), held to the stats of the factory it is filed for over the janitor's skill window. Pure: `cards.ts` reads `nemia stats
 * --json --by step --factory <the card's factory> --from <window's first day> --to <its last>` and the factory's kept skills, narrows them
 * to the facts of one card (`SkillCardFacts`), hands them here, and files nothing where a card is refused.
 *
 * So the janitor suggests and never acts, and what it suggests stands on numbers: a skill is suggested for retiring only where a step was
 * offered it and no step loaded it, never one the person chose to keep; a new skill only on a sign the stats hold in `signRuns` runs or
 * more, never one a step it names is already offered, and, where it would list a step past its harness's budget, only paired with one of
 * that step's skills to retire.
 *
 * The words of a refusal are `cards.ts`'s, never these laws': only which refusal is due.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The two kinds of skill card: a new skill to write, or a skill to stop offering. */
export type SkillCardKind = 'new-skill' | 'retire-skill';

/** What the skill a new-skill card pairs with retiring is: none named, or one each step the card names is offered, or not. */
export type Retires = 'none' | 'offered' | 'unoffered';

/** One sign a new-skill card cites, as the stats hold it: whether they hold it at all, and in how many runs it came back. */
export type SignFound = { readonly found: boolean; readonly runs: number };

/**
 * One card's facts, as `cards.ts` narrows the stats to them. The fields of one kind are read only for that kind.
 * - `kept`: (retire) the skill is one of the factory's kept skills, which a person chose to keep;
 * - `offeredSteps`: (retire) the steps of the window whose tries were offered it, as the stats measured them;
 * - `loads`: (retire) its loads over those steps;
 * - `alreadyOffered`: (new) a step the card names is offered a skill of that name already;
 * - `signs`: (new) each sign the card cites — a refused call, a review finding's rule, a topic a session worked out — as the stats hold it;
 * - `full`: (new) a step the card names would list its skills past its harness's budget with the new one, where the budget is measured;
 * - `retires`: (new) the skill it names to retire with it.
 */
export type SkillCardFacts = {
  readonly kind: SkillCardKind;
  readonly kept: boolean;
  readonly offeredSteps: number;
  readonly loads: number;
  readonly alreadyOffered: boolean;
  readonly signs: readonly SignFound[];
  readonly full: boolean;
  readonly retires: Retires;
};

/**
 * Why a skill card is not filed: `kept` (a skill the person chose to keep), `unoffered` (no step of the window was offered it), `loaded`
 * (a step loaded it in the window), `exists` (a step the card names is offered it already), `unseen` (a sign it cites is none the stats
 * hold), `thin` (no sign it cites came back in enough runs), `retires-unoffered` (the skill it pairs with retiring is not offered on a step
 * it names), `full` (a step it names would list past its budget and it names none to retire).
 */
export type SkillCardRefusal = 'kept' | 'unoffered' | 'loaded' | 'exists' | 'unseen' | 'thin' | 'retires-unoffered' | 'full';

/** A skill card fit to file, or refused and why. */
export type SkillCardVerdict = { readonly kind: 'fit' } | { readonly kind: 'refused'; readonly reason: SkillCardRefusal };

const retire = (f: SkillCardFacts) => f.kind === 'retire-skill';
const fresh = (f: SkillCardFacts) => f.kind === 'new-skill';
const refusedFor = (v: SkillCardVerdict, reason: SkillCardRefusal) => v.kind === 'refused' && v.reason === reason;

/** Every sign the card cites is one the stats hold. */
const allFound = (f: SkillCardFacts) => f.signs.every((s) => s.found);

/** One sign the card cites came back in `signRuns` runs or more: enough to suggest a skill on. */
const comesBack = (f: SkillCardFacts, signRuns: number) => f.signs.some((s) => s.found && s.runs >= signRuns);

const skillCardSpec = spec<(facts: SkillCardFacts, signRuns: number) => SkillCardVerdict>({
  requires: ({ input: [facts, signRuns] }) =>
    Number.isInteger(signRuns) &&
    signRuns >= 1 &&
    Number.isInteger(facts.offeredSteps) &&
    facts.offeredSteps >= 0 &&
    Number.isInteger(facts.loads) &&
    facts.loads >= 0 &&
    facts.signs.every((s) => Number.isInteger(s.runs) && s.runs >= 0),
  ensures: {
    retireFitExactly: {
      description: 'A retire card is filed exactly when the skill is not kept, a step of the window was offered it, and no step loaded it',
      condition: ({ input: [f], output }) =>
        !retire(f) || (output.kind === 'fit') === (!f.kept && f.offeredSteps > 0 && f.loads === 0),
    },
    keptIsNeverRetired: {
      description: 'A skill the person chose to keep is never suggested for retiring',
      condition: ({ input: [f], output }) => !retire(f) || !f.kept || refusedFor(output, 'kept'),
    },
    unofferedIsNotRetired: {
      description: 'A skill no step of the window was offered is not suggested for retiring: there is nothing to stop offering',
      condition: ({ input: [f], output }) => !retire(f) || f.kept || f.offeredSteps > 0 || refusedFor(output, 'unoffered'),
    },
    loadedIsNotRetired: {
      description: 'A skill a step loaded in the window is not suggested for retiring',
      condition: ({ input: [f], output }) =>
        !retire(f) || f.kept || f.offeredSteps === 0 || f.loads === 0 || refusedFor(output, 'loaded'),
    },
    newFitExactly: {
      description:
        'A new-skill card is filed exactly when no step it names has the skill, every sign it cites is held, one came back in enough runs, and a step it would fill past its budget gets a skill to retire that the step is offered',
      condition: ({ input: [f, signRuns], output }) =>
        !fresh(f) ||
        (output.kind === 'fit') ===
          (!f.alreadyOffered &&
            allFound(f) &&
            comesBack(f, signRuns) &&
            f.retires !== 'unoffered' &&
            (!f.full || f.retires === 'offered')),
    },
    offeredIsNotNew: {
      description: 'A skill a step it names is offered already is not suggested again as new',
      condition: ({ input: [f], output }) => !fresh(f) || !f.alreadyOffered || refusedFor(output, 'exists'),
    },
    unseenSignIsRefused: {
      description: 'A new-skill card citing a sign the stats do not hold is refused for it',
      condition: ({ input: [f], output }) => !fresh(f) || f.alreadyOffered || allFound(f) || refusedFor(output, 'unseen'),
    },
    thinSignsAreRefused: {
      description: 'A new-skill card none of whose signs came back in enough runs, none cited included, is refused as thin',
      condition: ({ input: [f, signRuns], output }) =>
        !fresh(f) || f.alreadyOffered || !allFound(f) || comesBack(f, signRuns) || refusedFor(output, 'thin'),
    },
    retiresMustBeOffered: {
      description: 'A new-skill card pairing with retiring a skill a step it names is not offered is refused for it',
      condition: ({ input: [f, signRuns], output }) =>
        !fresh(f) ||
        f.alreadyOffered ||
        !allFound(f) ||
        !comesBack(f, signRuns) ||
        f.retires !== 'unoffered' ||
        refusedFor(output, 'retires-unoffered'),
    },
    fullNeedsARetire: {
      description: 'A new skill that would list a step past its harness budget, with no skill named to retire, is refused as full',
      condition: ({ input: [f, signRuns], output }) =>
        !fresh(f) ||
        f.alreadyOffered ||
        !allFound(f) ||
        !comesBack(f, signRuns) ||
        f.retires !== 'none' ||
        !f.full ||
        refusedFor(output, 'full'),
    },
    reasonsKeepToTheirKind: {
      description: 'A retire card is refused only for a retire reason, and a new-skill card only for a new-skill reason',
      condition: ({ input: [f], output }) =>
        output.kind === 'fit' ||
        (retire(f)
          ? output.reason === 'kept' || output.reason === 'unoffered' || output.reason === 'loaded'
          : output.reason !== 'kept' && output.reason !== 'unoffered' && output.reason !== 'loaded'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SkillCardVerdictOf = Implementation<typeof skillCardSpec>;
