/**
 * What a read of a session's transcript says of a record that is not there (agent-runtime, src/service/transcript-gone.ts):
 * `transcriptGone`, asked after each read, of the attempt read and of its task's journal. No record is a fact of the read, never an error:
 * a session that has not written one yet is read again later, and one whose record went is not.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Why an ended session has no record to read: `removed`, its task let its records go; `missing`, something else took it or none was
 * written.
 */
export type TranscriptGone = 'removed' | 'missing';

/**
 * The read's facts: whether a record was `found`; whether the attempt has `ended` with the harness's own id on the journal; and whether its
 * task has let its records go (`letGo`).
 */
export type TranscriptRead = { readonly found: boolean; readonly ended: boolean; readonly letGo: boolean };

const transcriptGoneSpec = spec<(read: TranscriptRead) => TranscriptGone | undefined>({
  ensures: {
    aRecordFoundIsRead: {
      description: 'A record that is there is never said to be gone, though its task let it go: another task may still keep it',
      condition: ({ input: [read], output }) => (read.found ? output === undefined : true),
    },
    aSessionStillToWriteIsNotGone: {
      description: 'A session that has not ended under an id of its own has no record gone: it may still write one',
      condition: ({ input: [read], output }) => (!read.ended ? output === undefined : true),
    },
    aRemovedRecordSaysSo: {
      description: 'An ended session with no record, whose task let its records go, reads as removed',
      condition: ({ input: [read], output }) => (!read.found && read.ended && read.letGo ? output === 'removed' : true),
    },
    aLostRecordSaysSo: {
      description: 'An ended session with no record, whose task let nothing go, reads as missing',
      condition: ({ input: [read], output }) => (!read.found && read.ended && !read.letGo ? output === 'missing' : true),
    },
  },
});

/** The type of `transcriptGone`, which its code takes. */
export type TranscriptGoneOf = Implementation<typeof transcriptGoneSpec>;
