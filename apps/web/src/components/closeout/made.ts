/** What a step's views are drawn from (`Made`), read off the step as the run's page has it: its closeout's view and its gate's alike. */
import type { StepView } from '@/lib/runView';
import { stepFilesOf } from '@/lib/stepPart';
import type { Made } from './ViewNode';

/**
 * What the step's view is drawn from: its closeout's output and questions, its gate's budgets and changes, its asks, and
 * the files it named.
 * @param run The run's id.
 * @param step The step, as the run's view has it.
 * @param drawn What the view is drawn as: the closeout whole, or the step's gate.
 */
export const madeOf = (run: string, step: StepView, drawn: 'whole' | 'gate') =>
  ({
    step: step.name,
    awaiting: step.gate?.awaiting ?? false,
    questions: (field) => step.closeout?.questions.find((q) => q.field === field)?.questions ?? null,
    budgets: step.gate?.budgets ?? null,
    changes: step.gate?.changes ?? null,
    asks: step.stepAsks ?? null,
    files: { run, named: stepFilesOf(step).named },
    output: step.closeout?.output ?? {},
    headed: false,
    drawn,
  }) satisfies Made;
