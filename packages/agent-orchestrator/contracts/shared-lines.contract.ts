/**
 * An agent's list field with the lines of a template's file in it (agent-orchestrator, src/template/shared-lines.ts): a list field of an
 * agent's harness block (`claude: { fence: { allowedTools: [...] } }`) holds strings, its own lines, and `{ path }` items, each naming one
 * file of the template that holds lines several agents share. `withSharedLines` answers the list the render writes into the factory's tree:
 * every item in its place, a `{ path }` item replaced by the lines of the file it names (`linesOf`, read and refused by the lint before the
 * render runs), and a line already written kept at its first place and not written again. Nothing is added that neither the agent nor a
 * file it names says.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One item of an agent's list field: its own line, or the file of the template whose lines it takes. The YAML writes a line as a plain
 * string; it is handed in as `{ line }`, since the verifier models a union of records and not one of a string and a record.
 */
export type ListItem = { readonly line: string } | { readonly path: string };

const isPath = (item: ListItem): item is { readonly path: string } => 'path' in item;

/** The lines `linesOf` holds for the file `path` among its own entries: none for a name it holds only through Object (`constructor`). */
const linesIn = (linesOf: Readonly<Record<string, readonly string[]>>, path: string) =>
  Object.entries(linesOf).find(([name]) => name === path)?.[1] ?? [];

const withSharedLinesSpec = spec<(items: readonly ListItem[], linesOf: Readonly<Record<string, readonly string[]>>) => readonly string[]>({
  requires: ({ input: [items, linesOf] }) => items.every((item) => !isPath(item) || linesOf[item.path] !== undefined),
  /**
   * That every line of a file the agent names is in the answer, that no other line is, and that each is written once are held by
   * `src/template/shared-lines.test.ts`: tsverify 0.10.2 leaves the last two `bounded` here (out of work at the default `--work`,
   * 16 and 18 s), and the first it cannot take from `everyLine`, which does not prove it, though `everyLine` and `onceEach` below prove
   * the steps they are made of.
   */
  ensures: {
    everyOwnLineKept: {
      description: 'Every line the agent writes itself is in the answer',
      condition: ({ input: [items], output }) => items.every((item) => isPath(item) || output.includes(item.line)),
    },
  },
});

/**
 * Every line of a list field, each `{ path }` item replaced by its file's lines, a line written twice kept twice
 * (src/template/shared-lines.ts, `everyLine`): what `withSharedLines` hands `onceEach`, a spec of its own so that its laws lean on these
 * rather than on the `flatMap`. That every line of a file the agent names is kept, tsverify 0.10.3 leaves `bounded` (out of work, 24 s):
 * held by the test.
 */
const everyLineSpec = spec<(items: readonly ListItem[], linesOf: Readonly<Record<string, readonly string[]>>) => readonly string[]>({
  ensures: {
    everyOwnLineKept: {
      description: 'Every line the agent writes itself is in the answer',
      condition: ({ input: [items], output }) => items.every((item) => isPath(item) || output.includes(item.line)),
    },
    noOtherLine: {
      description: 'No line is in the answer that neither the agent nor a file it names writes',
      condition: ({ input: [items, linesOf], output }) =>
        output.every((line) => items.some((item) => (isPath(item) ? linesIn(linesOf, item.path).includes(line) : item.line === line))),
    },
  },
});

/** `everyLine`'s type, which `src/template/shared-lines.ts` takes. */
export type EveryLine = Implementation<typeof everyLineSpec>;

/**
 * A list with each line written once, at its first place (src/template/shared-lines.ts, `onceEach`): the step `withSharedLines` ends on, a
 * spec of its own so that its laws lean on these rather than on a loop read inside them.
 */
const onceEachSpec = spec<(lines: readonly string[]) => readonly string[]>({
  ensures: {
    everyLineKept: {
      description: 'It keeps every line of the list',
      condition: ({ input: [lines], output }) => lines.every((line) => output.includes(line)),
    },
    noLineAdded: {
      description: 'It answers no line the list does not hold',
      condition: ({ input: [lines], output }) => output.every((line) => lines.includes(line)),
    },
    eachLineOnce: {
      description: 'It answers each line once',
      condition: ({ output }) => output.every((line, i) => !output.slice(0, i).includes(line)),
    },
  },
});

/** `onceEach`'s type, which `src/template/shared-lines.ts` takes. */
export type OnceEach = Implementation<typeof onceEachSpec>;

/** `withSharedLines`'s type, which `src/template/shared-lines.ts` takes. */
export type WithSharedLines = Implementation<typeof withSharedLinesSpec>;
