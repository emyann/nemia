/**
 * What a proposal's change of a factory's settings does to access (`settingsAsked`), once the change is judged (`settingsJudged`,
 * src/factory/settings/judged.verb.ts): read from the files filled with the settings before and after (`settingsPairs`). Writes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { programsOf } from '../factory/applied/applied.store.ts';
import type { RenderedAt } from '../factory/applied/rendered.verb.ts';
import { filedFactory } from '../factory/door/factories.store.ts';
import { workedOn } from '../factory/factory.ts';
import { settingsJudged, type SettingsAt, type SettingsSent } from '../factory/settings/judged.verb.ts';
import { stepFiles, stepFilled } from '../folder/folder.ts';
import { workflowNeedsRead, workflowSettings } from '../folder/folder.store.ts';
import type { SettingsHeld } from '../setting/setting.ts';
import { WorkflowError } from '../step/step.ts';
import { settingsPairs, type SettingsFilled } from './settings-access.ts';

/**
 * The step files of the workflow `workflow` in `dir`, each filled with `settings`, by `<workflow>/<step>`; one that does not fill left
 * out.
 */
const stepsFilled = (workflow: string, dir: string, settings: SettingsHeld, repository: boolean) => {
  const declared = workflowSettings(dir);
  return stepFiles(fs.readdirSync(dir)).flatMap((file) => {
    const step = path.basename(file, '.md');
    try {
      const text = stepFilled(step, fs.readFileSync(path.join(dir, file), 'utf8'), declared, settings, { repository });
      return [[`${workflow}/${step}`, text] as const];
    } catch (err) {
      if (err instanceof WorkflowError) return [];
      throw err;
    }
  });
};

/** The command that checks each machine need the page of the workflow `workflow` in `dir` declares, by `<workflow>/<need>`. */
const needsFilled = (workflow: string, dir: string, settings: SettingsHeld) =>
  workflowNeedsRead(dir, settings).needs.map(({ name, check }) => [`${workflow}/${name}`, check] as const);

/** A render as `settingsPairs` reads it. */
const renderOf = (render: RenderedAt) => ({ entries: render.entries, programs: programsOf(render.entries), hires: render.hires });

/**
 * Where a refusal of the settings a proposal asks points: the Factory `name` among the proposal's objects.
 * @param name The factory's name.
 */
export const proposedAt = (name: string) =>
  ({ kind: 'Proposal', path: `spec.objects[Factory/${name}].spec.settings` }) satisfies SettingsAt;

/**
 * The change `asked` of the settings of the factory `name`, judged against the factory as it is (`settingsJudged`, which refuses it): the
 * access of each step and file the settings fill otherwise.
 * @param home The store's root folder.
 * @param name The factory's name.
 * @param asked The settings the proposal names, each with its value or null.
 */
export const settingsAsked = Effect.fn('settingsAsked')(
  function* (home: string, name: string, asked: SettingsSent) {
    const factory = yield* filedFactory(name, 'upgrade');
    const { settings, held, dirs, before, after } = yield* settingsJudged(home, factory, asked, proposedAt(name));
    const repository = workedOn(factory)[0] !== undefined;
    const filled = (values: SettingsHeld, rendered: RenderedAt | undefined) =>
      ({
        steps: new Map([...dirs].flatMap(([workflow, dir]) => stepsFilled(workflow, dir, values, repository))),
        needs: new Map([...dirs].flatMap(([workflow, dir]) => needsFilled(workflow, dir, values))),
        render: rendered === undefined ? undefined : renderOf(rendered),
      }) satisfies SettingsFilled;
    return settingsPairs(filled(held, before), filled(settings, after));
  },
  (access, home) => Effect.provideService(access, StoreRoot, home),
);
