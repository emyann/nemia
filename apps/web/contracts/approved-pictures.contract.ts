/**
 * Whether the board's approved pictures are the stories' (apps/web, `.storybook/approved.ts`, `unapprovedOf`): each story has one approved
 * picture, in the dark theme, `test/approved/<story id>.png`; a picture of a story that is gone is stray, since Vitest writes a reference
 * and never prunes one.
 *
 * The facts are read by the caller, never here: the ids of the stories there are (Storybook's own, `toId(title, storyNameFromExport(…))`,
 * off each story file), and the ids the pictures are named by. `test/approved.test.ts` refuses the folder while any list of the answer
 * holds a value.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the approved folder owes or holds astray, each list of story ids once each, in the order of the list it comes from. */
export type Unapproved = {
  /** A story with no picture, in the order of the stories. */
  readonly unpictured: readonly string[];
  /** A picture that is no story's, in the order of the pictures. */
  readonly stray: readonly string[];
};

/** Whether `list` holds no value twice: none is among those before it. */
const once = (list: readonly string[]) => list.every((one, at) => !list.slice(0, at).includes(one));

/** Whether `out` holds exactly the values of `from` that `keep` keeps, and nothing else. */
const exactly = (out: readonly string[], from: readonly string[], keep: (one: string) => boolean) =>
  from.every((one) => out.includes(one) === keep(one)) && out.every((one) => from.includes(one));

const unapprovedSpec = spec<(stories: readonly string[], pictures: readonly string[]) => Unapproved>({
  ensures: {
    unpicturedExactly: {
      description: 'A story is owed its picture exactly when the folder holds none of it',
      condition: ({ input: [stories, pictures], output }) => exactly(output.unpictured, stories, (id) => !pictures.includes(id)),
    },
    strayExactly: {
      description: 'A picture is stray exactly when no story has its id',
      condition: ({ input: [stories, pictures], output }) => exactly(output.stray, pictures, (id) => !stories.includes(id)),
    },
    unpicturedOnce: {
      description: 'The stories owed a picture are named once each where the stories are',
      condition: ({ input: [stories], output }) => !once(stories) || once(output.unpictured),
    },
    strayOnce: {
      description: 'The stray pictures are named once each where the pictures are',
      condition: ({ input: [, pictures], output }) => !once(pictures) || once(output.stray),
    },
  },
});
export type UnapprovedOf = Implementation<typeof unapprovedSpec>;
