/**
 * Who owns a file of a factory's home (agent-orchestrator, src/factory/home/home.ts, `homeFileOwner`): the template owns the home's page,
 * the memory file its sessions read, and each skill the home holds owns its own folder. Nothing else belongs in a home, so nothing else is
 * owned: a settings file, a list of servers, a folder of rules, a backup, or a file under the skills folder that no skill holds. What
 * nobody owns is shown on the factory (its `HomeOwned` condition, `nemia doctor`) and is what a proposal of the Factory may remove
 * (`homeFiles`), and nothing else is.
 *
 * `page` and `folders` are paths from the home's root: the page, and the folder of each skill the home holds, one with a `SKILL.md`, with
 * its trailing `/`. Where a harness reads both is the runtime's word, handed in. A template's layout asks the same question of its own
 * `home/` (`template-layout.contract.ts`), so a template carries no file its factory would show as nobody's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Who owns a file of a home: the factory's template, a skill, or nobody. */
export type HomeFileOwner = 'template' | 'skill' | null;

/** Whether `file` is in one of the skills' `folders`. */
const inHeldSkill = (file: string, folders: readonly string[]) => folders.some((folder) => file.startsWith(folder));

const homeFileOwnerSpec = spec<(file: string, page: string, folders: readonly string[]) => HomeFileOwner>({
  ensures: {
    pageIsTheTemplates: {
      description: "The template owns the home's page, and no other file of it",
      condition: ({ input: [file, page], output }) => (output === 'template') === (file === page),
    },
    skillOwnsItsFolder: {
      description: 'A skill the home holds owns every file of its folder, and no file outside one is a skill’s',
      condition: ({ input: [file, page, folders], output }) => (output === 'skill') === (file !== page && inHeldSkill(file, folders)),
    },
  },
});

/** `homeFileOwner`'s type, which the code takes: it then imports nothing of tsverify. */
export type HomeFileOwnerOf = Implementation<typeof homeFileOwnerSpec>;
