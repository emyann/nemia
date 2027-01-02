/**
 * What the board shows of a gate of files once it is answered: which answer of each file (`lastOfEach`, proved by
 * `contracts/gate-answered.contract.ts`), the files of a try's answers as the frame takes them, each with what was said of it
 * (`answeredFiles`), and which files a gate's view and the viewer's sheet list (`answersShown`, `gateFilesOf`). Pure.
 */
import type { FilesAnswered } from 'objects';
import type { LastOfEach } from '../../contracts/gate-answered.contract.ts';
import type { Frozen } from 'ui/facts/frozen';
import { ANSWERED, owedFiles, type AnsweredFile } from 'ui/facts/gateOwed';
import type { StepView } from './runView.ts';

/**
 * The places of the answers shown: for each file, its last.
 * @param paths The file of each answer, oldest answer first.
 * @public tsverify proves it through this export.
 */
export const lastOfEach: LastOfEach = (paths) => paths.flatMap((path, i) => (paths.some((later, j) => j > i && later === path) ? [] : [i]));

/**
 * The files of a try's answers, each once, as `filesShown` takes them, with the answer it got last: who gave it, when, whose decision it
 * was, and the words of a no, its own or those given for the whole.
 * @param answers The answers of the try, oldest first.
 */
function answeredFiles(answers: readonly Frozen<FilesAnswered>[]) {
  const all = answers.flatMap(({ items, ...given }) => items.map((item) => ({ item, ...given })));
  return lastOfEach(all.map(({ item }) => item.path)).flatMap((place) =>
    all.slice(place, place + 1).flatMap(({ item, at, actor, decided, message }) => {
      const words = item.answer === 'decline' ? (item.message ?? message ?? null) : null;
      return owedFiles([item]).map(
        (file) => ({ ...file, said: { answer: item.answer, words, at, actor, decided } }) satisfies AnsweredFile,
      );
    }),
  );
}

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

/**
 * The files of a step's gate, as the viewer's sheet lists them: those answered at the try shown, each marked with its answer, else those
 * the gate lists; then those it only shows, marked unaccepted.
 * @param step The step, as the run's view has it.
 */
export function gateFilesOf(step: StepView) {
  const answered = answersShown(step);
  const marked = (mark: string | undefined, word: string) => (mark === undefined ? word : `${mark}, ${word.toLowerCase()}`);
  const unasked = owedFiles((step.gate?.files?.unasked ?? []).filter((file) => !answered.some((one) => one.path === file.path))).map(
    (file) => ({ ...file, mark: marked(file.mark, 'Unaccepted') }),
  );
  if (answered.length === 0) return [...owedFiles(step.gate?.files?.items ?? []), ...unasked];
  return [...answered.map(({ said, ...file }) => ({ ...file, mark: marked(file.mark, ANSWERED[said.answer]) })), ...unasked];
}
