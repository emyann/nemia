/**
 * How a part a person answers is headed while it waits for the answer: its title and a few words beside it, one set for whoever may answer
 * and one for whoever only reads. It is read from what the part draws and from its context alone, so every surface says it the same way.
 * Once the answer is given a part is headed as any other. Pure.
 */
import type { ViewPart, ViewChanges } from './viewParts.ts';
import type { ViewContext } from './viewContext.ts';
import { widens } from './changeAnswers.ts';
import { thingsNote } from './askStands.ts';
import type { Question } from './closeoutParts.ts';
import type { Frozen } from './frozen.ts';
import { recommendedOf } from './question-draft/questionDraft.ts';

/** The heading of a part that waits for an answer: its words, those beside it, and whether it is in the ink of what waits on a person. */
export type AskedHead = { readonly title: string; readonly note: string | null; readonly yours: boolean };

/** What is said beside the questions of a person who may answer them. */
const questionsNote = (questions: readonly Frozen<Question>[]) => {
  const count = `${questions.length} question${questions.length === 1 ? '' : 's'}`;
  return questions.some((q) => recommendedOf(q).length > 0) ? `${count} · its picks are marked` : count;
};

/** What is said beside the changes: how many there are, cards where every one is a new card, and when they happen. */
const changesNote = (changes: ViewChanges) => {
  const filed = changes.every((c) => c.kind === 'Card' && c.action === 'create');
  const [thing, done] = filed ? ['card', 'filed'] : ['change', 'made'];
  const many = `${changes.length} ${thing}${changes.length === 1 ? '' : 's'} · ${done} when you approve, unless unticked`;
  return changes.some(widens) ? `${many}. Answer what widens access.` : many;
};

/** The heading of the questions of `field`: `Decide`, or, where several fields ask some, the title its schema gives it; never its name. */
const questionsHead = (field: string, { data, may }: ViewContext) => {
  const asked = data.questions[field] ?? [];
  if (asked.length === 0) return null;
  const alone = Object.values(data.questions).filter((questions) => questions.length > 0).length === 1;
  const given = alone ? undefined : data.titles[field];
  return { title: given ?? (may.answer ? 'Decide' : 'Questions'), note: may.answer ? questionsNote(asked) : null, yours: false };
};

/** The heading of the things to do of `field`; none where it only waits for work. */
const asksHead = (field: string, { data, may }: ViewContext) => {
  const note = thingsNote((data.asks ?? []).filter((ask) => ask.field === field && ask.kind === 'do'));
  return note === null ? null : { title: may.answer ? 'For you to do' : 'To do', note, yours: may.answer };
};

/**
 * The heading of a part while what it draws waits for a person, null where nothing of it does, or where it heads itself (`headsItself`).
 * The count of the files left moves, so the part that draws it says it (`Asked`).
 * @param type The part.
 * @param field The field it draws, empty for none.
 * @param context What it is drawn from.
 */
export function askedHeadOf(type: ViewPart, field: string, context: ViewContext) {
  const { state, data, does } = context;
  if (state !== 'open') return null;
  const heads: { [K in ViewPart]?: () => AskedHead | null } = {
    Questions: () => questionsHead(field, context),
    Asks: () => asksHead(field, context),
    Changes: () =>
      does.changes !== null && data.changes !== null && data.changes.length > 0
        ? { title: 'Confirm', note: changesNote(data.changes), yours: true }
        : null,
    Budgets: () =>
      does.amounts !== null && data.budgets?.from === 'proposed'
        ? { title: 'Budgets', note: 'It proposes; change one before you approve', yours: false }
        : null,
    ChangedFiles: () => (data.owed === null ? null : { title: 'Changed files', note: data.owed.message, yours: false }),
  };
  return heads[type]?.() ?? null;
}

/**
 * Whether a part that waits for a person, and that this viewer only reads, says in a heading of its own what it draws: the gate's changes
 * and its budgets, so no field's title goes over it.
 * @param type The part.
 * @param context What it is drawn from.
 */
export const headsItself = (type: ViewPart, context: ViewContext) => {
  const { state, data, does } = context;
  return (
    state === 'open' &&
    ((type === 'Changes' && does.changes === null && (data.changes?.length ?? 0) > 0) ||
      (type === 'Budgets' && does.amounts === null && data.budgets !== null))
  );
};
