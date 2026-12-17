/**
 * `nemia skills add` and `nemia skills update`, asked of the api's Skill group, in the person's library: a skill installed from its
 * source and pinned, and an installed skill updated on the person's word; and the lines each prints of what the api answers.
 */
import {
  SKILL_GETS,
  SKILLS_ADD_WORDS,
  SKILLS_DROP_WORDS,
  SKILLS_UPDATE_WORDS,
  SKILLS_USE_WORDS,
  type Skill,
  type SkillGets,
  type SkillUpdated,
  type Args,
} from 'objects';
import { asked } from '../../objects.ts';
import { pathSent, said, switchArg, textArg } from '../requests.ts';

/** A commit as a person reads it: its first seven characters. */
const short = (commit: string) => commit.slice(0, 7);

/** A source that names a folder of this machine by a path, to be sent as the daemon reads it. */
const sourceSent = (typed: string) => (typed.startsWith('.') || typed.startsWith('/') ? pathSent(typed) : typed);

/** The lines naming each file an update changes, under `label`. */
const filesLines = ({ added, removed, changed }: SkillUpdated['changed']) => [
  ...added.map((file) => `  added    ${file}`),
  ...removed.map((file) => `  removed  ${file}`),
  ...changed.map((file) => `  changed  ${file}`),
];

/**
 * `nemia skills add <source>`'s runner: the skill installed, and where it is pinned, with its license and how to add it to a factory.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function skillsAdd(args: Args) {
  const source = textArg(args, 'source') ?? '';
  const skill = textArg(args, 'skill');
  const ref = textArg(args, 'ref');
  const commit = textArg(args, 'commit');
  const dryRun = switchArg(args, 'dryRun');
  const made = await asked(SKILLS_ADD_WORDS.name, (c) =>
    c.skills.install({
      payload: {
        source: sourceSent(source),
        ...(skill !== undefined && { skill }),
        ...(ref !== undefined && { ref }),
        ...(commit !== undefined && { commit }),
        ...(dryRun && { dryRun }),
      },
    }),
  );
  if ('installed' in made) {
    const { installed: plan } = made;
    const named = plan.license.name ?? plan.license.file;
    said([
      `${made.name}  would be installed from ${plan.source}  ${plan.ref}@${short(plan.commit)}  (commit ${plan.commit})`,
      named ? `license: ${named}` : 'no license found: check you may use it before you give it to a factory',
      'nothing was written',
    ]);
    return 0;
  }
  const installed = made.status.installed;
  const license = installed?.license.name ?? installed?.license.file;
  said([
    `${made.metadata.name}  installed from ${installed?.source ?? source}  ${installed?.ref ?? ''}@${short(installed?.commit ?? '')}`,
    license ? `license: ${license}` : 'no license found: check you may use it before you give it to a factory',
    `use it in a factory: nemia skills use ${made.metadata.name} --gets named --factory <factory>`,
    "written for a person at a terminal? have an agent follow Nemia's skill adapt-a-skill to say what a step gives it: nemia get skills adapt-a-skill -o yaml",
  ]);
  return 0;
}

/** The line that says where one skill stands: what an update would do and the files it changes or you edited. */
function standing(update: SkillUpdated) {
  const head = `${update.name}  ${short(update.from)} -> ${short(update.to)}  ${update.kind}`;
  return [head, ...(update.kind === 'edited' ? update.edited.map((file) => `  edited   ${file}`) : filesLines(update.changed))];
}

/**
 * `nemia skills update [<name>]`'s runner: with a name, the skill updated and the files it changed; with none, each installed skill
 * of the library and what an update would do, and nothing written.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function skillsUpdate(args: Args) {
  const name = textArg(args, 'name');
  if (name !== undefined) {
    const discardEdits = switchArg(args, 'discardEdits');
    const done = await asked(SKILLS_UPDATE_WORDS.name, (c) =>
      c.skills.update({ params: { name }, payload: discardEdits ? { discardEdits } : {} }),
    );
    said(done.kind === 'current' ? [`${name}  is current at ${short(done.to)}`] : standing(done));
    return 0;
  }
  const library = await asked(SKILLS_UPDATE_WORDS.name, (c) => c.skills.listLibrary({ query: { origin: 'user' } }));
  const all = ('items' in library ? (library.items as readonly Skill[]) : []).filter((skill) => skill.status.installed !== undefined);
  const installed = all.filter((skill) => skill.status.installed?.plugin === undefined);
  const fromPlugins = all.length - installed.length;
  if (!installed.length) {
    said([
      'no skill of your library was installed on its own from a source: nemia skills add <source>',
      ...(fromPlugins > 0 ? [`${fromPlugins} skills came with a plugin: update them with nemia plugins update`] : []),
    ]);
    return 0;
  }
  const lines: string[] = [];
  for (const { metadata } of installed) {
    const update = await asked(SKILLS_UPDATE_WORDS.name, (c) =>
      c.skills.update({ params: { name: metadata.name }, payload: { dryRun: true } }),
    );
    lines.push(...(update.kind === 'current' ? [`${update.name}  current at ${short(update.to)}`] : standing(update)));
  }
  said([
    ...lines,
    '',
    ...(fromPlugins > 0 ? [`${fromPlugins} skills came with a plugin: update them with nemia plugins update`] : []),
    'nothing was written: update one with nemia skills update <name>',
  ]);
  return 0;
}

/**
 * `nemia skills use <name> --gets <who> --factory <factory>`'s runner: who gets the skill in the factory, written to its list.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function skillsUse(args: Args) {
  const params = { namespace: textArg(args, 'factory') ?? '', name: textArg(args, 'name') ?? '' };
  const gets = SKILL_GETS.find((one): one is SkillGets => one === textArg(args, 'gets'));
  const repository = textArg(args, 'repository');
  if (gets === undefined) return 2;
  const row = await asked(SKILLS_USE_WORDS.name, (c) =>
    c.skilluses.put({ params, query: {}, payload: { gets, ...(repository !== undefined && { repository }) } }),
  );
  const { state, gets: now, storedIn, message } = row.status;
  said([
    `${row.metadata.name} in ${params.namespace}: ${now}, stored in ${storedIn ?? 'nowhere'}, ${state}${message ? `, ${message}` : ''}`,
  ]);
  return 0;
}

/**
 * `nemia skills drop <name> --factory <factory>`'s runner: the factory's row of the skill forgotten.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function skillsDrop(args: Args) {
  const params = { namespace: textArg(args, 'factory') ?? '', name: textArg(args, 'name') ?? '' };
  const row = await asked(SKILLS_DROP_WORDS.name, (c) => c.skilluses.delete({ params }));
  said([`${row.metadata.name} dropped from the list of ${params.namespace}`]);
  return 0;
}
