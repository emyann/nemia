/**
 * The answers a gate of files was given, kept on the gated step for the run (agent-orchestrator, src/gate-files/gate-files.ts), so what
 * was accepted or declined can be read once the gate is past. An answer is written once and never changed: it says which try it was for,
 * who gave it and when, the two commits its files were read at, and what was said of each file. A yes that stands is on its approval, and
 * comes here as the approval is spent; a no comes here as the work it sent back is filed. A pass may meet the same answer again, since
 * the approval it is read from is set aside after the record is written: it is then kept once. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Actor, Decided } from 'objects';
import type { FileOwed } from './gate-files.contract.ts';

/**
 * What was said of one file at a gate, at the content it was listed at, with the words of a no that had its own; and `says`, the sentence
 * a step before the gate had said of the file, where one had.
 */
export type FileAnswered = FileOwed & { readonly answer: 'accept' | 'decline'; readonly message?: string; readonly says?: string };

/** What tells an answer from the others of its step: a try may be answered again once the branch moved after a yes. */
export type AnswerMark = { readonly try: number; readonly at: string };

/**
 * One answer of a gate of files, whole: `message` is the words given for all of it, and `refused` why a no was not taken, where the run
 * went on past the gate before it was filed. `decided` is whose decision it was, as who gave it says: absent, they did not say.
 */
export type FilesAnswer = AnswerMark & {
  readonly base: string;
  readonly head: string;
  readonly files: readonly FileAnswered[];
  readonly message?: string;
  readonly actor?: Actor;
  readonly decided?: Decided;
  readonly refused?: string;
};

/** Whether two are one answer. */
const oneAnswer = (a: AnswerMark, b: AnswerMark) => a.try === b.try && a.at === b.at;

const answersKeptSpec = spec<(kept: readonly FilesAnswer[], answer: FilesAnswer) => readonly FilesAnswer[]>({
  /** A try is numbered, from 1. */
  requires: ({ input: [kept, answer] }) => answer.try >= 1 && kept.every((k) => k.try >= 1),
  ensures: {
    noAnswerIsLost: {
      description: 'Each answer kept before is still kept, in its place',
      condition: ({ input: [kept], output }) =>
        kept.every((k, i) => {
          const now = output.at(i);
          return now !== undefined && oneAnswer(now, k);
        }),
    },
    theAnswerIsKept: {
      description: 'The answer given is kept',
      condition: ({ input: [, answer], output }) => output.some((o) => oneAnswer(o, answer)),
    },
    onceEach: {
      description: 'One answer more is kept exactly where the answer was not kept already',
      condition: ({ input: [kept, answer], output }) =>
        output.length === (kept.some((k) => oneAnswer(k, answer)) ? kept.length : kept.length + 1),
    },
  },
});

/** `answersKept`'s type: the answers kept on a step once `answer` is met, oldest first. */
export type AnswersKept = Implementation<typeof answersKeptSpec>;
