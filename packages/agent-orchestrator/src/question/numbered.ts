/**
 * The terminal's names for a step's questions: each question numbered 1, 2… across its asked fields in the order `askedQuestions` gives
 * them, the order the board answers them in, and each option lettered a, b… (`aa` past `z`). `nemia decide` prints them so
 * (`questionLines`), and `--answer 1=a` names them back, resolved to the board's own answers, by question title and option label
 * (`numberedAnswers`), before the package's `answerRefusal` and `answerText` read them. Pure.
 */
import type { DecisionQuestion } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import type { StepSpec } from '../step/step.ts';
import { askedQuestions, recommendedOf, type Answer, type Asked, type Question } from './question.ts';

/**
 * The letter of the option at `index` from 0: `a` to `z`, then `aa`, `ab`… The board and the cli letter options by `objects`'
 * `optionLetter`, the same function, which `numbered.test.ts` holds this one equal to: a value of `objects` would load all of effect
 * into the pure entries this file is reached from (`test/refusal.test.ts`).
 * @param index The option's place among its question's options, from 0.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export const letterOf = (index: number): string =>
  index < 26 ? String.fromCharCode(97 + index) : `${letterOf(Math.floor(index / 26) - 1)}${letterOf(index % 26)}`;

/**
 * What a closeout asks, as data an answer names back: each question numbered on across the fields from 1, under the field it was asked in,
 * each option lettered and marked where it is recommended. What the run's decision carries (`StepQuestions`), and what `questionLines`
 * prints.
 * @param asked What the closeout asks, field by field, in the order `askedQuestions` gives them.
 */
export function numberedQuestions(asked: readonly Asked[]) {
  let n = 0;
  return asked.flatMap(({ field, questions }) =>
    questions.map((q) => ({
      number: ++n,
      field,
      title: q.title,
      body: q.body,
      options: q.options.map((o, i) => ({
        letter: letterOf(i),
        label: o.label,
        meaning: o.meaning,
        recommended: recommendedOf(q).includes(o.label),
      })),
      multiple: q.multiple,
    })),
  );
}

/** One question as `nemia decide` prints it: its number and title, its body, each option lettered, each recommended one marked, and how. */
const questionBlock = (q: DecisionQuestion) => [
  `  ${q.number}. ${q.title}`,
  ...(q.body.trim()
    ? q.body
        .trim()
        .split('\n')
        .map((line) => `     ${line}`)
    : []),
  ...q.options.map((o) => `     ${o.letter}  ${o.label}${o.meaning ? ` — ${o.meaning}` : ''}${o.recommended ? '  (recommended)' : ''}`),
  `     ${q.multiple ? 'choose one or more' : 'choose one'}, answer in your own words, or none (${q.number}=none)`,
];

/**
 * What a closeout asks, as `nemia decide` prints it: each field's name, then its questions, numbered on across the fields.
 * @param asked What the closeout asks, field by field, in the order `askedQuestions` gives them.
 */
export function questionLines(asked: readonly Asked[]) {
  const numbered = numberedQuestions(asked);
  return asked.flatMap(({ field }) => [`${field}:`, ...numbered.filter((q) => q.field === field).flatMap(questionBlock)]);
}

/**
 * The `--answer` a line that offers the verb shows, one for each question asked: `--answer 1=<letter> --answer 2=<letter>`.
 * @param count How many questions are asked.
 */
export const answerForm = (count: number) => Array.from({ length: count }, (_, i) => `--answer ${i + 1}=<letter>`).join(' ');

/**
 * What a line offering `nemia retry` or `nemia approve` to `step` gives after its name: an `--answer` for each question its closeout
 * `said` asks, and the note beside them; or `words`, the `--message` it offers where the closeout asks none.
 * @param step The step as its workflow says it; undefined where it is not known.
 * @param said What the step's closeout said, or the error it was read with; undefined where it has said nothing.
 * @param words What the line gives where the closeout asks no question.
 */
export const answersOr = (step: StepSpec | undefined, said: Closeout | { error: string } | undefined, words: string) => {
  const count = askedQuestions(step, said).flatMap((a) => a.questions).length;
  return count ? `${answerForm(count)} [--message "<note>"]` : words;
};

/** The forms an `--answer` takes, as its refusal says them. */
const FORMS =
  "`n=a`, `n=a,c` where the question takes several, `n=a: words` or `n: words`, `n=none` or `n=none: words` where none of its options fits, n the question's number";

/** What an `--answer` types for "none of the options fits", in place of its letters. */
const NONE = 'none';

/** One `--answer` value read: the question's number, the letters chosen, whether none fits, and the person's own words. */
type Typed = { n: number; letters: string[]; none: boolean; own?: string };

/**
 * An `--answer` value read (`1=a`, `2=a,c`, `3=b: words`, `3: words`, `4=none`, `4=none: words`), or null where it takes no form of them:
 * `none` stands alone, never beside a letter.
 */
function typedOf(value: string) {
  const m = /^\s*(\d+)\s*(?:=\s*([a-z]+(?:\s*,\s*[a-z]+)*))?\s*(?::([\s\S]*))?$/i.exec(value);
  if (!m) return null;
  const own = m[3]?.trim();
  if (m[2] === undefined && !own) return null;
  const letters = m[2] ? m[2].split(',').map((l) => l.trim().toLowerCase()) : [];
  const none = letters.includes(NONE);
  if (none && letters.length > 1) return null;
  return { n: Number(m[1]), letters: none ? [] : letters, none, ...(own ? { own } : {}) };
}

/** `typed` resolved against question `q`: its letters as the labels they name, or why one names none. */
function resolved(q: Question, typed: Typed, value: string) {
  const letters = q.options.map((_, i) => letterOf(i));
  const stray = typed.letters.find((l) => !letters.includes(l));
  if (stray !== undefined) {
    const offered = q.options.map((o, i) => `${letterOf(i)} (${o.label})`).join(', ');
    return { error: `--answer ${value}: "${q.title}" offers no ${stray}: its options are ${offered}.` } satisfies
      | Answer
      | { error: string } as Answer | { error: string };
  }
  const chose = typed.letters.flatMap((l) => {
    const option = q.options[letters.indexOf(l)];
    return option === undefined ? [] : [option.label];
  });
  return { question: q.title, chose, ...(typed.none ? { none: true } : {}), ...(typed.own ? { own: typed.own } : {}) } satisfies
    | Answer
    | { error: string } as Answer | { error: string };
}

/**
 * Each `--answer` value `typed` names, resolved against the questions a step asks now, numbered as `questionLines` numbers them: the
 * question's title, the labels its letters name, whether none of its options fits (`n=none`) and the person's own words, as the board
 * sends an answer; or why one cannot be read — a value in no form of them, `none` beside a letter among them, a number past the
 * questions asked or below 1, a letter its question does not offer. None for a step that asks none, which `answerRefusal` says itself.
 * What is left to refuse — a question answered twice or not at all, several labels where one is taken — is `answerRefusal`'s.
 *
 * @param questions The questions the step asks now, numbered as `questionLines` numbers them.
 * @param typed The `--answer` values typed, in the order given.
 * @param decide The command that prints the numbering, as the refusal of a number past them names it.
 */
export function numberedAnswers(questions: readonly Question[], typed: readonly string[], decide = 'nemia decide <runId>') {
  if (!questions.length) return [] satisfies Answer[] | { error: string };
  const answers: Answer[] = [];
  for (const value of typed) {
    const read = typedOf(value);
    if (!read)
      return { error: `--answer ${value} is not an answer: it takes ${FORMS}, quoted where it has spaces.` } satisfies
        | Answer[]
        | { error: string };
    const q = questions[read.n - 1];
    if (!q) {
      return {
        error: `--answer ${value} names question ${read.n}, and the step asks ${questions.length} now, numbered from 1 as ${decide} prints them.`,
      } satisfies Answer[] | { error: string };
    }
    const answer = resolved(q, read, value);
    if ('error' in answer) return answer satisfies Answer[] | { error: string };
    answers.push(answer);
  }
  return answers satisfies Answer[] | { error: string };
}
