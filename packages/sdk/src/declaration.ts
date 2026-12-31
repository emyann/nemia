/** The document of a program (`program.yaml`), read off what was said to it. Pure. */
import type { Said } from './program.ts';

/** `fields` with each that is undefined or empty left out. */
const filled = <T extends Readonly<Record<string, unknown>>>(fields: T) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0)),
  ) as Partial<T>;

/**
 * The Program document a program declares: the line that runs its bundle, whether factories share it, what it writes, listens to, takes
 * on and reads, and the variables it is given.
 * @param said What was said to the program.
 */
export const declarationOf = (said: Said) => {
  const answered = [...said.conditions, ...said.duties];
  const states = answered.flatMap(({ name, states: words }) => (words === undefined ? [] : [[name, words] as const]));
  return {
    apiVersion: 'nemia.dev/v1alpha1',
    kind: 'Program',
    metadata: { name: said.name, description: said.description },
    spec: {
      run: `node "$WF_CARRIED_FILES/${said.name}.mjs"`,
      ...filled({
        shared: said.shared || undefined,
        writes: answered.map(({ name }) => name),
        states: states.length === 0 ? undefined : Object.fromEntries(states),
        listens: said.events.map(({ event, narrowed: { workflow, step, labels } }) => filled({ event, workflow, step, labels })),
        duties: said.duties.map(({ name, phase, optional }) => filled({ condition: name, phase, optional: optional || undefined })),
        settings: Object.keys(said.settings),
        env: Object.keys(said.env).length === 0 ? undefined : said.env,
      }),
    },
  };
};

/** A program's document. */
export type Declaration = ReturnType<typeof declarationOf>;
