/**
 * Which columns the Tokens table draws in the room its frame has (`tokenColumnsOf`, apps/web, src/lib/tokens.ts, read by `TokenTable`
 * through `useFrameSize`): the name and when it expires always, then the user, the roles and when it was minted, each only where the
 * frame holds it whole beside the columns before it, so no column is cut and no time wraps. A column left out is still read in the
 * token's side sheet, which a press on the row opens. Where a narrow frame lacks room, Minted goes first, then Roles, then User. A frame
 * not drawn yet (width 0) draws every column.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The columns that come and go with the room, each true where the table draws it; the name and Expires are always drawn. */
export type TokenColumns = { readonly user: boolean; readonly roles: boolean; readonly minted: boolean };

/**
 * The room each column takes, in CSS pixels at the board's 16-pixel rem: the name at least 10rem, the user 7rem, the roles 9rem, when it
 * was minted 9.5rem (`31 Dec 2025, 4:10 PM`, `instantWords`' longest, on one line in body-small) and when it expires 11rem (the same, and
 * the expired tag).
 */
const ROOM = { name: 160, user: 112, roles: 144, minted: 152, expires: 176 } as const;

/** The least width that holds the name and Expires, the columns always drawn. */
const ALWAYS = ROOM.name + ROOM.expires;

/** Whether the frame's width is unread: not drawn yet. */
const unread = (width: number) => width === 0;

const tokenColumnsOfSpec = spec<(width: number) => TokenColumns>({
  requires: ({ input: [width] }) => Number.isFinite(width) && width >= 0,
  ensures: {
    unreadDrawsAll: {
      description: 'A frame not drawn yet draws every column, so the first paint is the wide table and not a flash of a narrow one',
      condition: ({ input: [width], output }) => !unread(width) || (output.user && output.roles && output.minted),
    },
    userWhereItFits: {
      description: 'The user is drawn exactly where the frame holds it beside the name and Expires',
      condition: ({ input: [width], output }) => unread(width) || output.user === (width >= ALWAYS + ROOM.user),
    },
    rolesWhereTheyFit: {
      description: 'The roles are drawn exactly where the frame holds them beside the name, Expires and the user',
      condition: ({ input: [width], output }) => unread(width) || output.roles === (width >= ALWAYS + ROOM.user + ROOM.roles),
    },
    mintedWhereItFits: {
      description: 'When it was minted is drawn exactly where the frame holds it beside every other column',
      condition: ({ input: [width], output }) =>
        unread(width) || output.minted === (width >= ALWAYS + ROOM.user + ROOM.roles + ROOM.minted),
    },
    mintedGoesFirst: {
      description: 'Where room is short Minted goes first, then Roles, then User: a column drawn means every column before it is drawn',
      condition: ({ output }) => (!output.minted || output.roles) && (!output.roles || output.user),
    },
  },
});

/** `tokenColumnsOf`'s type, which src/lib/tokens.ts takes. */
export type TokenColumnsOf = Implementation<typeof tokenColumnsOfSpec>;
