/**
 * A closeout's questions read-only, with no control in them: each question a section of its own, its number, title and body, whether
 * it takes one answer or several, and each option a tile with its letter, its label and what it means, the agent's recommendation said. It
 * asks the api nothing, so a field's widget and a closeout's view draw it; answering is `Questions.tsx`'s, which draws the same heads.
 */
import { optionLetter } from 'objects';
import type { Question } from '../../lib/api/tries.ts';
import { recommendedOf } from '../../lib/question-draft/questionDraft.ts';
import { SERIES } from '../../lib/words';
import type { Frozen } from '../../lib/frozen';
import { Markdown } from '../markdown/Markdown';
import { Body, Label, Title } from '@/components/ui/ds';
import { StillTile } from '@/components/look';

/** A question's head: its number as an eyebrow, its title, its body, and whether it takes one answer or several. */
export function QuestionHead({ q, n }: { q: Frozen<Question>; n: number }) {
  return (
    <>
      <Label size="small" component="span" colorRole="on-surface-variant" className="block uppercase">
        {SERIES.eyebrow(n)}
      </Label>
      <Title size="medium" component="span" className="block text-on-surface">
        {q.title}
      </Title>
      <Markdown className="text-on-surface">{q.body}</Markdown>
      <Body component="p" data-takes={q.multiple ? 'any' : 'one'} className="text-on-surface-variant">
        {q.multiple ? SERIES.takesAny : SERIES.takesOne}
      </Body>
    </>
  );
}

/** One question read-only: its head, and each option as a tile with no control in it, the recommended ones saying so. */
function QuestionRead({ q, n }: { q: Frozen<Question>; n: number }) {
  return (
    <li data-question={q.title} className="space-y-2">
      <QuestionHead q={q} n={n} />
      <ul className="flex flex-col gap-2">
        {q.options.map((o, i) => (
          <li key={o.label} data-option={o.label}>
            <StillTile title={o.label} description={o.meaning} letter={optionLetter(i)} recommended={recommendedOf(q).includes(o.label)} />
          </li>
        ))}
      </ul>
    </li>
  );
}

/**
 * The questions of one field of a closeout, in the order asked, numbered from one, under the field's name unless `headed` is false.
 * @param props.field The field's name; none where the questions are of no field.
 * @param props.questions The questions, as the closeout parsed them.
 * @param props.headed Whether the field's name is said over them.
 */
export function QuestionsRead({
  field,
  questions,
  headed = true,
}: {
  field?: string;
  questions: readonly Frozen<Question>[];
  headed?: boolean;
}) {
  return (
    <section data-questions={field} aria-label={headed ? field : undefined} className="min-w-0 space-y-2">
      {field && headed && (
        <Body size="small" component="h4" colorRole="on-surface-variant" className="font-mono">
          {field}
        </Body>
      )}
      <Body size="medium" component="div" className="contents">
        <ol className="space-y-4">
          {questions.map((q, i) => (
            <QuestionRead key={q.title} q={q} n={i + 1} />
          ))}
        </ol>
      </Body>
    </section>
  );
}
