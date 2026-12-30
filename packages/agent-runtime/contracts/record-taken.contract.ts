/**
 * What the host does with the conversation a walled session leaves in the folder its harness ran under (agent-runtime,
 * src/harness/taken.ts): `recordTaken`, asked once nothing of the session runs any more, for the conversation its run is known
 * by, and again on every pass that still finds it there. The host keeps one record for each conversation, by its id, in the
 * harness's folder that is the host's own. The id a run is known by is read off what the session printed, so it is the session's word, and gives
 * it no right to another session's record; that the run was started to resume the conversation is the host's word.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the host's folder keeps under the transcript's id, compared with what the session left: `none`, no record; `holds`, a record
 * that begins with everything the session left; `differs`, a record that does not.
 */
export type KeptRecord = 'none' | 'holds' | 'differs';

/** What becomes of the record: `take`, the session's becomes the host's; `keep`, the host has it all; `leave`, the host's is another's. */
export type RecordTaken = 'take' | 'keep' | 'leave';

const recordTakenSpec = spec<(kept: KeptRecord, resumed: boolean) => RecordTaken>({
  ensures: {
    aNewConversationIsTaken: {
      description: 'A conversation the host keeps no record of is taken, whatever the session was started from',
      condition: ({ input: [kept], output }) => (kept === 'none' ? output === 'take' : true),
    },
    aRecordHeldWholeIsKept: {
      description: 'A record that already holds everything the session left is kept as it is, so asking again changes nothing',
      condition: ({ input: [kept], output }) => (kept === 'holds' ? output === 'keep' : true),
    },
    aResumedConversationGrows: {
      description: 'The conversation the host itself had this session resume is taken where the session went on with it',
      condition: ({ input: [kept, resumed], output }) => (kept === 'differs' && resumed ? output === 'take' : true),
    },
    anothersRecordStands: {
      description: "A record of a conversation this session was not started on is never replaced by the session's",
      condition: ({ input: [kept, resumed], output }) => (kept === 'differs' && !resumed ? output === 'leave' : true),
    },
  },
});

/** The type of `recordTaken`, which its code takes. */
export type RecordTakenOf = Implementation<typeof recordTakenSpec>;
