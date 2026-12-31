/**
 * The words said to a step before anything of it was filed, as its first try has them (`keptBefore`, src/say/say.ts): what that try's
 * brief carries, what the runs list counts, and what the run's object serves on the step, so the three cannot disagree. Once a try is
 * behind the step they are that try's, not the current one's; what a later try is handed of words no session read is `unheardFor`'s.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Run, SaidBefore } from '../src/record/record.ts';

/** Whether tries of the step are behind it. */
const triesBehind = (run: Run, name: string) => Object.hasOwn(run.steps, name) && (run.steps[name]?.tries?.length ?? 0) > 0;

/** The words the run keeps for the step, none where it keeps none. */
const wordsKept = (run: Run, name: string) =>
  run.saidBefore !== undefined && Object.hasOwn(run.saidBefore, name) ? (run.saidBefore[name] ?? []) : [];

const keptBeforeSpec = spec<(run: Run, name: string) => readonly SaidBefore[]>({
  ensures: {
    theFirstTryHasThemAll: {
      description: 'A step with no try behind it, filed or not, has every word kept for it, each as kept and in the order said',
      condition: ({ input: [run, name], output }) => {
        if (triesBehind(run, name)) return true;
        const kept = wordsKept(run, name);
        return (
          output.length === kept.length &&
          kept.every((word, i) => output.at(i)?.at === word.at && output.at(i)?.text === word.text && output.at(i)?.by === word.by)
        );
      },
    },
    aLaterTryHasNone: {
      description: 'A step with a try behind it has none: they were that try’s',
      condition: ({ input: [run, name], output }) => !triesBehind(run, name) || output.length === 0,
    },
  },
});

/** `keptBefore`'s type, which `src/say/say.ts` takes: it then imports nothing of tsverify. */
export type KeptBefore = Implementation<typeof keptBeforeSpec>;
