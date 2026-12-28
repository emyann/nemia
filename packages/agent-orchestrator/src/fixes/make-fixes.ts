/**
 * The ways out of a refused make of a factory from a template (`factory add`), and of a refused takeover of one made by hand (`factory
 * adopt`), as the refusal carries them (`details.remedies`), beside those they share with an upgrade (`upgrade-fixes.ts`). A takeover is
 * made again as its preview, whatever was refused, so no way out takes a factory over. Pure, as `fixes.ts`.
 */
import { type Act, DRY_RUN_ALL } from 'objects';
import { again, cardStartCall, type RefusedCall, served } from './fixes.ts';
import type { UpgradeAsked } from './upgrade-fixes.ts';

/** The template `given` as an argument where a name says it; a folder or an archive is left to whoever made the call. */
const templateNamed = (given: string | undefined) => {
  const args: Act['args'] = given === undefined || given.includes('/') ? {} : { template: { value: given } };
  return args;
};

/**
 * The call that makes a factory from a template.
 * @param name The factory's name.
 * @param template The template as it was given.
 */
export const addCall = (name: string, template: string) =>
  ({ command: 'factory add', args: { name: { value: name }, ...templateNamed(template) } }) satisfies RefusedCall;

/**
 * The call that previews the takeover of a factory by a template.
 * @param factory The factory's name.
 * @param template The template as it was given; undefined where none was.
 */
export const adoptCall = (factory: string, template: string | undefined) =>
  ({
    command: 'factory adopt',
    args: { factory: { value: factory }, ...templateNamed(template), dryRun: { value: DRY_RUN_ALL } },
  }) satisfies RefusedCall;

/**
 * A template that cannot make the factory, or take it over: another named, or this one mended.
 * @param call The call refused.
 */
export const otherTemplateFixes = (call: RefusedCall) =>
  served([
    { name: 'Name another template', ...again(call, { template: { open: 'template' } }) },
    { name: 'Mend the template', hint: 'Correct the template, then try again.' },
  ]);

/**
 * A takeover of a factory made from a template already: its upgrade, previewed.
 * @param factory The factory's name.
 */
export const templatedFixes = (factory: string) =>
  served(
    [
      {
        name: 'Upgrade it',
        acts: [
          { command: 'factory upgrade', args: { factory: { value: factory }, to: { open: 'x.y.z' }, dryRun: { value: DRY_RUN_ALL } } },
        ],
      },
    ],
    factory,
  );

/**
 * A takeover that would leave cards or schedules with no workflow: the cards started first or given another workflow, the schedules
 * deleted, then the takeover previewed again.
 * @param asked The factory and the call refused.
 * @param cards The names of the cards filed and not started.
 * @param schedules The workflows scheduled.
 */
export const strandedFixes = (asked: UpgradeAsked, cards: readonly string[], schedules: readonly string[]) =>
  served(
    [
      ...(cards.length === 0
        ? []
        : [
            { name: cards.length === 1 ? 'Start the card' : 'Start the cards', acts: cards.map(cardStartCall), ...again(asked.call) },
            {
              name: cards.length === 1 ? 'Give it another workflow' : 'Give them another workflow',
              hint: `Name a workflow the template offers on the \`workflow:\` line of ${cards.join(', ')}, then try again.`,
            },
          ]),
      ...(schedules.length === 0
        ? []
        : [
            {
              name: schedules.length === 1 ? 'Delete the schedule' : 'Delete the schedules',
              acts: schedules.map((workflow) => ({
                command: 'delete',
                args: { resource: { value: `schedules/${workflow}` }, namespace: { value: asked.factory } },
              })),
              ...again(asked.call),
            },
          ]),
    ],
    asked.factory,
  );

/** Folders of a factory already in the store that a template would write over: words, since what to keep of them is the person's. */
export const leftoverFixes = () =>
  served([{ name: 'Clear what is there', hint: 'Keep what you need of what is there, remove it, then try again.' }]);
