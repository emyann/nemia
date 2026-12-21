/**
 * A closeout's questions read-only, with no control in them: each question a section of its own, its number, title and body, whether
 * it takes one answer or several, and each option a tile with its label and what it means, the agent's recommendation tagged. It asks
 * the api nothing, so a field's widget and a closeout's view draw it; answering is `Questions.tsx`'s, which draws the same heads.
 */
import type { Question } from '../../lib/api/tries.ts';
import { recommendedOf } from '../../lib/question-draft/questionDraft.ts';
import { SERIES } from '../../lib/words';
import type { Frozen } from '../../lib/frozen';
import { Markdown } from '../markdown/Markdown';
import { Body, Label, Tag, Title } from '@/components/ui/ds';
import { CutTag } from '@/components/look';

/** An option's title: its label, tagged where the agent recommends it. */
export function OptionTitle({ label, recommended }: { label: string; recommended: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span>{label}</span>
      {recommended && (
        <CutTag>
          <Tag data-recommended variant="tonal" color="secondary" className="uppercase">
            {SERIES.recommended}
          </Tag>
        </CutTag>
      )}
    </span>
  );
}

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

/** One question read-only: its head, and each option as a tile with no control in it, the recommended ones tagged. */
function QuestionRead({ q, n }: { q: Frozen<Question>; n: number }) {
  return (
    <li data-question={q.title} className="space-y-2">
      <QuestionHead q={q} n={n} />
      <ul className="flex flex-col gap-2">
        {q.options.map((o) => (
          <li key={o.label} data-option={o.label} className="border border-outline-variant px-4 py-2">
            <Title size="small" component="span" className="block text-on-surface">
              <OptionTitle label={o.label} recommended={recommendedOf(q).includes(o.label)} />
            </Title>
            <Body component="span" className="text-on-surface-variant">
              {o.meaning}
            </Body>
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
