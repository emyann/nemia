/**
 * What the board shows of a gate of files once it is answered: which answer of each file (`lastOfEach`, proved by
 * `contracts/gate-answered.contract.ts`), the files of a try's answers as the frame takes them, each with what was said of it
 * (`answeredFiles`), and which files a gate's view and the viewer's sheet list (`answersShown`, `gateFilesOf`). Pure.
 */
import type { FilesAnswered } from 'objects';
import type { LastOfEach } from '../../contracts/gate-answered.contract.ts';
import type { Frozen } from 'ui/facts/frozen';
import { owedFiles } from 'ui/facts/gateOwed';
import type { StepView } from './runView.ts';

/**
 * The places of the answers shown: for each file, its last.
 * @param paths The file of each answer, oldest answer first.
 * @public tsverify proves it through this export.
 */
export const lastOfEach: LastOfEach = (paths) => paths.flatMap((path, i) => (paths.some((later, j) => j > i && later === path) ? [] : [i]));

/**
 * The files of a try's answers, each once, as `filesShown` takes them, with the answer it got last: who gave it, when, and the words of a
 * no, its own or those given for the whole.
 * @param answers The answers of the try, oldest first.
 */
export function answeredFiles(answers: readonly Frozen<FilesAnswered>[]) {
  const all = answers.flatMap(({ items, at, actor, message }) => items.map((item) => ({ item, at, actor, message })));
  return lastOfEach(all.map(({ item }) => item.path)).flatMap((place) =>
    all.slice(place, place + 1).flatMap(({ item, at, actor, message }) => {
      const words = item.answer === 'decline' ? (item.message ?? message ?? null) : null;
      return owedFiles([item]).map((file) => ({ ...file, said: { answer: item.answer, words, at, actor } }));
    }),
  );
}

/** A file a gate was answered about. */
export type AnsweredFile = ReturnType<typeof answeredFiles>[number];

/**
 * The files answered at the gate of the try a step shows: none while the gate waits for an answer to that try, and none where it was given
 * none.
 * @param step The step, as the run's view has it.
 */
export function answersShown(step: StepView) {
  const tried = step.tries.find((t) => t.try === step.shown);
  if (tried === undefined || (tried.current && step.gate?.awaiting)) return [];
  return answeredFiles(tried.filesAnswered ?? []);
}

/** What was said of a file, in a word. */
export const ANSWERED = { accept: 'Accepted', decline: 'Declined' } as const;

/**
 * The files of a step's gate, as the viewer's sheet lists them: those answered at the try shown, each saying its answer, else those the
 * gate lists.
 * @param step The step, as the run's view has it.
 */
export function gateFilesOf(step: StepView) {
  const answered = answersShown(step);
  if (answered.length === 0) return owedFiles(step.gate?.files?.items ?? []);
  return answered.map(({ said, ...file }) => ({
    ...file,
    says: file.says === undefined ? ANSWERED[said.answer] : `${file.says}, ${ANSWERED[said.answer].toLowerCase()}`,
  }));
}
