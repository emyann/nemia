/**
 * The letters a factory's mark draws (apps/web, src/lib/factoryMark.ts, `markLetters`), from the factory's name and the names it is
 * shown among: its initial, or its first two letters where another factory shown beside it has the same initial (the owner's drawing
 * of 2 Dec, nav-Identity: "Two factories with one initial take their first two letters"). The letters are the name's as written; the
 * mark sets them in capitals, which is a style, not a letter.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether another factory among `among`, not `name` itself, begins with the same letter as `name`. */
const initialShared = (name: string, among: readonly string[]) =>
  among.some((other) => other !== name && other.charAt(0) === name.charAt(0));

const markLettersSpec = spec<(name: string, among: readonly string[]) => string>({
  requires: ({ input: [name] }) => name.length >= 1,
  ensures: {
    initialWhenNoOtherSharesIt: {
      description: 'A factory whose initial no other factory shown beside it has is marked by that initial alone',
      condition: ({ input: [name, among], output }) => (initialShared(name, among) ? true : output === name.slice(0, 1)),
    },
    firstTwoLettersWhenAnotherSharesIt: {
      description: 'A factory whose initial another factory shown beside it has is marked by its first two letters',
      condition: ({ input: [name, among], output }) => (initialShared(name, among) ? output === name.slice(0, 2) : true),
    },
  },
});
export type MarkLetters = Implementation<typeof markLettersSpec>;
