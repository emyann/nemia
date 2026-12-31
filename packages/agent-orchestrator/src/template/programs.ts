/**
 * What a template's programs declare (`programs/<name>/program.yaml`), and why one is refused as the template is checked (check.ts): each
 * kind of declaration judged by its own file beside this one, and put at its place in the program's document. Pure.
 */
import { dutiesRefused } from './duties.ts';
import { stringsOf, type Refusal } from './layout.ts';
import { listensRefused } from './listens.ts';
import { programEnvRefused } from './program-env.ts';
import { settingsRefused } from './program-settings.ts';
import { statesRefused } from './states.ts';

/** What the template holds that a program is judged by: each program's spec and each setting, by name. */
type Declared = {
  readonly programs: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  readonly settings: ReadonlyMap<string, unknown>;
};

/** A condition's name: lower-case letters, digits and dashes, opening on a letter, as a check's `condition:` is written. */
const CONDITION_NAME = /^[a-z][a-z0-9-]*$/;

/**
 * What a program declares that cannot run or write: a `run:` that is blank, a condition it writes whose name no check could wait on, a
 * state no write could give (`statesRefused`), an event it could never hear (`listensRefused`), a duty that names nothing
 * (`dutiesRefused`), a variable it cannot be given (`programEnvRefused`), and a setting it names that nothing declares
 * (`settingsRefused`).
 * @param held The template's programs and settings.
 */
export function programRefusals(held: Declared) {
  const refusedDuties = dutiesRefused([...held.programs].map(([name, { writes, duties }]) => ({ name, writes, duties })));
  return [...held.programs].flatMap(([name, spec]) => {
    const file = `programs/${name}/program.yaml`;
    const blank =
      typeof spec.run === 'string' && !spec.run.includes('${{') && spec.run.trim() === ''
        ? [
            {
              file,
              at: ['spec', 'run'],
              message: `the program ${name} has no \`run:\` line, the command the daemon keeps running: write one.`,
            },
          ]
        : [];
    const names = stringsOf(spec.writes)
      .filter(([written]) => !CONDITION_NAME.test(written))
      .map(([written, i]) => ({
        file,
        at: ['spec', 'writes', i],
        message: `the program ${name} writes \`${written}\`, which is no condition's name: lower-case letters, digits and dashes, opening on a letter.`,
      }));
    const rest = [
      ...statesRefused({ name, writes: spec.writes, states: spec.states }),
      ...listensRefused({ name, listens: spec.listens }),
      ...programEnvRefused({ name, env: spec.env, shared: spec.shared }, true),
      ...settingsRefused({ name, settings: spec.settings }, (setting) => held.settings.has(setting)),
      ...refusedDuties.filter((refused) => refused.name === name),
    ].map(({ at, message }) => ({ file, at: ['spec', ...at], message }));
    return [...blank, ...names, ...rest] satisfies Refusal[];
  });
}
