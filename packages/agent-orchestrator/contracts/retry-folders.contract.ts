/**
 * Whether a try may still be asked of a run whose folders went (agent-orchestrator, src/retry/retry-folders.ts, `foldersGone`; no code
 * yet). Read by the refusal of a person's retry and so by every door that offers one, and by the pass before it continues a session. A
 * work folder of a folder run is on no branch, so nothing makes it again; a transcript is one session's, and a fresh session needs none.
 */
import type { RetryMode } from 'objects';
import { type Implementation, spec } from '@emyann/tsverify';

/** Why a try is refused for what is gone: the folders the run's steps work in, or the transcript of the session it would continue. */
export type FoldersGone = 'WorkGone' | 'TranscriptGone';

/** What is read of the run and of the step's last try. */
export type RetryFoldersFacts = {
  readonly mode: RetryMode;
  /** The run's work folders were removed, or are being removed. */
  readonly workGone: boolean;
  /** The transcript of the session the step's last try left was let go. */
  readonly transcriptGone: boolean;
};

const foldersGoneSpec = spec<(facts: RetryFoldersFacts) => FoldersGone | null>({
  ensures: {
    withoutItsFolderNothingIsTried: {
      description: 'A run whose work folders are gone is refused every try, in those words, whatever became of its transcripts',
      condition: ({ input: [f], output }) => (output === 'WorkGone') === f.workGone,
    },
    aSessionWithNoTranscriptIsNotContinued: {
      description: 'A try that would continue a session whose transcript is gone is refused for it where the folder still stands',
      condition: ({ input: [f], output }) => f.workGone || !(f.mode === 'continue' && f.transcriptGone) || output === 'TranscriptGone',
    },
    aTryThatContinuesNoneIsTaken: {
      description: 'A fresh try and a recheck are never refused for a transcript, nor is a try whose session still has its own',
      condition: ({ input: [f], output }) => output !== 'TranscriptGone' || (f.mode === 'continue' && f.transcriptGone),
    },
  },
});
export type FoldersGoneOf = Implementation<typeof foldersGoneSpec>;
