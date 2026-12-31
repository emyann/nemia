/**
 * What becomes of the record a harness wrote of a session, its transcript and what lies beside it, when a caller asks for it to go
 * (agent-runtime): `recordPlace` (src/harness/records.ts), whose folder the record lies in, and `recordFate` (src/service/record-fate.ts),
 * whether it goes. Asked for each session of a settled task, and for each record no task names, and again by every call that is
 * repeated: a record left is judged anew, by what the store and the disk say then.
 *
 * The machine user's own harness folder is a person's: a session with no harness folder writes there beside that person's own, and
 * nothing in it is ever removed, whoever names it and whatever folder the caller handed. Every path given here is real, each link on the
 * way followed and none ending in a separator, so a link out of a handed folder lies where it leads.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Whose folder a record lies in: `Handed`, a harness folder the caller handed or one the runtime made for its sessions; `UsersOwn`, the
 * machine user's own harness folder; `Outside`, neither, as where a link in a handed folder leads.
 */
export type RecordPlace = 'Handed' | 'UsersOwn' | 'Outside';

/**
 * Why a record is left: `UsersOwn` and `Outside`, its place; `Named`, a task the store keeps still names the session and has not let its
 * records go; `Unsure`, whether one does cannot be told, a journal being unread, or a session at work not yet known by its id.
 */
export type RecordLeft = 'UsersOwn' | 'Outside' | 'Named' | 'Unsure';

/** What becomes of a record: `Remove`, or why it is left. */
export type RecordFate = 'Remove' | RecordLeft;

/** Whether the path `at` is the folder `folder` or lies in it: `/a/.claude-2` does not lie in `/a/.claude`. */
const liesIn = (at: string, folder: string) => at === folder || at.startsWith(folder + '/');

const recordPlaceSpec = spec<(at: string, users: readonly string[], handed: readonly string[]) => RecordPlace>({
  ensures: {
    theUsersOwnFolderWins: {
      description: "A record in the machine user's own harness folder is the user's, though the caller handed that folder or one around it",
      condition: ({ input: [at, users], output }) => (users.some((folder) => liesIn(at, folder)) ? output === 'UsersOwn' : true),
    },
    onlyThereIsItTheUsers: {
      description: "A record that lies in none of the user's own folders is never called the user's",
      condition: ({ input: [at, users], output }) => (output === 'UsersOwn' ? users.some((folder) => liesIn(at, folder)) : true),
    },
    handedOnlyInAHandedFolder: {
      description: 'A record is the caller’s to have removed only where it lies in a folder it handed or the runtime made',
      condition: ({ input: [at, , handed], output }) => (output === 'Handed' ? handed.some((folder) => liesIn(at, folder)) : true),
    },
    aHandedFolderIsKnown: {
      description: "A record in a handed folder and in none of the user's own is the caller's",
      condition: ({ input: [at, users, handed], output }) =>
        handed.some((folder) => liesIn(at, folder)) && !users.some((folder) => liesIn(at, folder)) ? output === 'Handed' : true,
    },
  },
});

/** The type of `recordPlace`, which its code takes. */
export type RecordPlaceOf = Implementation<typeof recordPlaceSpec>;

const recordFateSpec = spec<(place: RecordPlace, named: boolean, unsure: boolean) => RecordFate>({
  ensures: {
    nothingOfTheUsersGoes: {
      description: "A record in the machine user's own folder is left as the user's, whatever names it",
      condition: ({ input: [place], output }) => (place === 'UsersOwn' ? output === 'UsersOwn' : true),
    },
    nothingOutsideGoes: {
      description: 'A record in no folder that was handed is left as outside, whatever names it',
      condition: ({ input: [place], output }) => (place === 'Outside' ? output === 'Outside' : true),
    },
    aNamedRecordStays: {
      description: 'A record a kept task still names is left for that task, and said to be named',
      condition: ({ input: [place, named], output }) => (place === 'Handed' && named ? output === 'Named' : true),
    },
    aDoubtKeepsIt: {
      description: 'A record nobody is seen to name is left while a journal or a session that may name it is unread',
      condition: ({ input: [place, named, unsure], output }) => (place === 'Handed' && !named && unsure ? output === 'Unsure' : true),
    },
    theLastTaskTakesIt: {
      description: 'A record in a handed folder that no kept task names goes, with every journal read',
      condition: ({ input: [place, named, unsure], output }) => (place === 'Handed' && !named && !unsure ? output === 'Remove' : true),
    },
  },
});

/** The type of `recordFate`, which its code takes. */
export type RecordFateOf = Implementation<typeof recordFateSpec>;
