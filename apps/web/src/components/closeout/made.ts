/** What a step's views are drawn from (`Made`), read off the step as the run's page has it: its closeout's view and its gate's alike. */
import type { StepView } from '@/lib/runView';
import type { Made } from './ViewNode';

/**
 * What the step's view is drawn from: its closeout's output and questions, its gate's budgets and changes, and its asks.
 * @param step The step, as the run's view has it.
 * @param drawn What the view is drawn as: the closeout whole, or the step's gate.
 */
export const madeOf = (step: StepView, drawn: 'whole' | 'gate') =>
  ({
    step: step.name,
    awaiting: step.gate?.awaiting ?? false,
    questions: (field) => step.closeout?.questions.find((q) => q.field === field)?.questions ?? null,
    budgets: step.gate?.budgets ?? null,
    changes: step.gate?.changes ?? null,
    asks: step.stepAsks ?? null,
    output: step.closeout?.output ?? {},
    headed: false,
    drawn,
  }) satisfies Made;
