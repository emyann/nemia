/** The face of `question/`: a question as data, its answers and their words, and the terminal's numbering of them, by name. */
export {
  answerRefusal,
  answersInOrder,
  answerText,
  approvedAnswerText,
  askedQuestions,
  closeoutRefusals,
  expandShapes,
  questionFields,
  questionRefusals,
  questionsOf,
  SHAPE_KEY,
  SHAPES,
} from './question.ts';
export type { Answer, Asked, Question } from './question.ts';
export { leftUnanswered } from './left-unanswered.ts';
export { answersOr, numberedAnswers, numberedQuestions, questionLines } from './numbered.ts';
