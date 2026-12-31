/**
 * The Skill: a skill folder a factory's starts can find, served as an object in the factory's namespace. Its `spec` is what its SKILL.md
 * says: its title, description, tags and examples, whether it is loaded whole every turn (`preload`), and its instructions. Its `status`
 * is what Nemia reads of it: where it was found, its card entry or why it has none, what it costs a turn, the agents that give it, where
 * a builtin one is already found, the command that copies it, and its revision. Its other text files, at any depth in its folder, are in
 * its spec (`files`, where it has any); every file of its folder is served by path alone (`SkillFiles`).
 *
 * Beside it, the body a write is sent (`SkillWrite`). Plain Schemas of JSON.
 */
import { Schema, Struct } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { SKILL_HELD_IN, SKILL_SOURCE_TYPES } from './words.ts';
import { CATALOG_TRUSTS } from './catalog-words.ts';
import { SKILL_UPDATE_KINDS } from './words-skill-update.ts';
import { CardSkill, SkillCost, WriteMeta, definitionStatus } from './definition.ts';

const Text = Schema.NullOr(Schema.String);
const Words = Schema.NullOr(Schema.Array(Schema.String));

/**
 * A text file of a skill's folder beside its SKILL.md: its path in the folder, with `/`, at any depth, and its text. A file that is not
 * text — a picture — is never one.
 */
export const SkillFile = Schema.Struct({
  path: Schema.String.annotate({ description: "The file's path in the skill's folder, with / between folders." }),
  text: Schema.String.annotate({ description: "The file's text." }),
});
export type SkillFile = typeof SkillFile.Type;

/**
 * A skill as its SKILL.md says it; a key unset is null or left out. Its `files` are the folder's other text files, served where it holds
 * any; a write that gives them gives the whole set, so one left out is removed, and a file that is not text is never touched.
 */
export const SkillSpec = Schema.Struct({
  title: Schema.optionalKey(Text.annotate({ description: "The skill's title; null or absent where its SKILL.md sets none." })),
  description: Schema.optionalKey(Text.annotate({ description: "The skill's description; null or absent where its SKILL.md sets none." })),
  tags: Schema.optionalKey(Words.annotate({ description: "The skill's tags; null or absent where its SKILL.md sets none." })),
  examples: Schema.optionalKey(Words.annotate({ description: "The skill's examples; null or absent where its SKILL.md sets none." })),
  preload: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether the skill is loaded whole every turn.' })),
  body: Schema.String.annotate({ description: "The skill's instructions: what its SKILL.md says after its keys." }),
  files: Schema.optionalKey(
    Schema.Array(SkillFile).annotate({
      description: "The folder's other text files; a write that gives them gives the whole set, so one left out is removed.",
    }),
  ),
}).annotate({
  description:
    "The skill as its SKILL.md says it: its title, description, tags, examples, whether it is preloaded, its body, and its folder's other text files.",
});
export type SkillSpec = typeof SkillSpec.Type;

/**
 * An agent that gives a skill: its place — the factory's own, in its tree, the repository's, the person's or Nemia's builtin — and its
 * name.
 */
export const SkillUser = Schema.Struct({
  from: Schema.Literals(['factory', 'repo', 'user', 'builtin']).annotate({
    description:
      "The agent's place: the factory's own tree, the repository, the person's library (`user`) or Nemia's builtin workflows (`builtin`).",
  }),
  name: Schema.String.annotate({ description: "The agent's name." }),
});

/** Where an installed skill came from, and what its library copy is pinned to. */
export const SkillInstalled = Schema.Struct({
  source: Schema.String.annotate({ description: 'The source as the person gave it: owner/repo, or a URL or a path.' }),
  sourceType: Schema.Literals(SKILL_SOURCE_TYPES).annotate({
    description: 'What kind of source it is: a repository on GitHub, any other git URL, or a folder of the machine Nemia runs on.',
  }),
  url: Schema.String.annotate({ description: 'The repository the skill was fetched from.' }),
  ref: Schema.String.annotate({ description: 'The branch or tag an update follows.' }),
  commit: Schema.String.annotate({ description: 'The commit the skill was installed or last updated at.' }),
  path: Schema.String.annotate({ description: "The skill's SKILL.md in the repository." }),
  license: Schema.Struct({
    name: Schema.NullOr(Schema.String).annotate({ description: "The license the skill's SKILL.md names; null where it names none." }),
    file: Schema.NullOr(Schema.String).annotate({
      description: 'The license file kept beside its SKILL.md; null where the repository holds none.',
    }),
  }).annotate({ description: "The skill's license: the name its SKILL.md gives, and the file that travels with the copy." }),
  digest: Schema.String.annotate({ description: "The digest of the skill's whole folder as it was installed." }),
  edited: Schema.Boolean.annotate({
    description:
      "Whether the folder in the library differs from what was installed: a person's edit, which an update never writes over unseen.",
  }),
  plugin: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The plugin that installed the skill, as <plugin>@<catalog>; absent for a skill installed on its own. Update it with nemia plugins update.',
    }),
  ),
  catalog: Schema.optionalKey(
    Schema.Struct({
      name: Schema.String.annotate({ description: 'The name of the catalog the skill was installed from.' }),
      trust: Schema.Literals(CATALOG_TRUSTS).annotate({
        description: "The catalog's trust label now, which changes nothing an install does.",
      }),
    }).annotate({
      description:
        "The catalog the skill was installed from, with its trust label: the plugin's catalog for a plugin's skill, else the catalog that holds its repository; absent where none does.",
    }),
  ),
}).annotate({
  description: 'Where the skill was installed from, the commit it is pinned to, its license, and whether it was edited since.',
});
export type SkillInstalled = typeof SkillInstalled.Type;

/** What Nemia reads of a skill; see the file's head. */
export const SkillStatus = Schema.Struct({
  ...definitionStatus,
  dir: Schema.String.annotate({ description: "The skill's folder." }),
  source: Text.annotate({ description: "The text of the skill's SKILL.md; null where it could not be read." }),
  entry: Schema.NullOr(CardSkill).annotate({ description: 'Its card entry; null where it has none.' }),
  error: Text.annotate({ description: 'Why it has no card entry; null where it has one.' }),
  preload: Schema.Boolean.annotate({ description: 'Whether it is loaded whole every turn.' }),
  cost: Schema.NullOr(SkillCost).annotate({ description: 'What it costs a turn; null where it cannot be counted.' }),
  usedBy: Schema.Array(SkillUser).annotate({ description: 'The agents that give it.' }),
  found: Schema.NullOr(Schema.Literals(['user', 'repo'])).annotate({
    description: 'Where a builtin skill is already found, the user library or the repository; null where it is not.',
  }),
  copyHint: Text.annotate({ description: 'The command that copies it; null where there is none.' }),
  heldIn: Schema.Literals(SKILL_HELD_IN).annotate({
    description:
      "Where it is held: the factory's home, the factory's own tree, a repository, the skills that repository's dependencies ship, a shared read-only volume, the library, or Nemia's own.",
  }),
  volume: Schema.NullOr(Schema.String).annotate({
    description:
      "The name of the volume that holds it; null where no volume does (the home, the factory's tree, the library, Nemia's own).",
  }),
  installed: Schema.optionalKey(SkillInstalled),
}).annotate({
  description:
    'What Nemia reads of the skill: where it was found, its card entry, what it costs a turn, the agents that give it, the command that copies it, and its revision.',
});
export type SkillStatus = typeof SkillStatus.Type;

/** A skill, as an object. Where its SKILL.md does not read as a draft, `spec` is its body alone and `status.error` says why. */
export const Skill = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Skill').annotate({ description: 'What the object is: a Skill, a folder of instructions a session can load.' }),
  metadata: ObjectMeta,
  spec: SkillSpec,
  status: SkillStatus,
});
export type Skill = typeof Skill.Type;

/** A page of a namespace's skills. */
export const SkillListed = Schema.Struct({
  ...Skill.fields,
  spec: SkillSpec.mapFields((fields) => ({
    ...Struct.omit(fields, ['body', 'files']),
    files: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({ path: Schema.String.annotate({ description: "The file's path in the skill's folder, with / between folders." }) }),
      ).annotate({ description: "The folder's other text files, by path alone: a read of the skill answers their text." }),
    ),
  })).annotate({
    description:
      "The skill as its SKILL.md says it, without its body or its files' text, which a read of the skill answers: its title, description, tags, examples, whether it is preloaded, and its folder's other files by path.",
  }),
  status: SkillStatus.mapFields(Struct.omit(['source'])).annotate({
    description: "What Nemia reads of the skill, without its SKILL.md's text, which a read of the skill answers.",
  }),
}).annotate({ description: "A skill as a list serves it, without its files' content (LISTED_WITHOUT)." });
type SkillListed = typeof SkillListed.Type;

/** A page of skills, each without its files' content. */
export const SkillList = listOf('Skill', SkillListed);
export type SkillList = typeof SkillList.Type;

/**
 * A skill of the person's library made (`POST …/skills`, `metadata.name` its name) or written (`PUT …/skills/<name>`,
 * `metadata.resourceVersion` the version it was read at): its spec whole, or `preload` alone.
 */
export const SkillWrite = Schema.Union([
  Schema.Struct({ metadata: WriteMeta, spec: SkillSpec }),
  Schema.Struct({
    metadata: WriteMeta,
    preload: Schema.Boolean.annotate({ description: 'Whether the skill is loaded whole every turn.' }),
  }),
]);
export type SkillWrite = typeof SkillWrite.Type;

/** A skill's files read into its spec (`POST /api/skills/read`): the name its SKILL.md says, and what its files say. */
export const SkillDrafted = Schema.Struct({
  metadata: Schema.Struct({ name: Schema.String.annotate({ description: 'The name its SKILL.md says.' }) }).annotate({
    description: 'The skill read, by its name.',
  }),
  spec: SkillSpec,
});
export type SkillDrafted = typeof SkillDrafted.Type;

/** The files of a skill's folder, by their path in it: SKILL.md among them. */
export const SkillFiles = Schema.Struct({
  paths: Schema.Array(Schema.String).annotate({ description: "The path of each file of the skill's folder, SKILL.md among them." }),
});
export type SkillFiles = typeof SkillFiles.Type;

/**
 * An install (`POST /api/skills/install`): the source as typed, the skill's name where the source holds several, and the ref
 * where it is not the default branch's.
 */
export const SkillInstall = Schema.Struct({
  source: Schema.String.annotate({
    description:
      'Where the skill is: owner/repo on GitHub, a GitHub folder URL, a page of skills.sh, a git URL, or the absolute path of a git repository on the machine Nemia runs on.',
  }),
  skill: Schema.optionalKey(Schema.String.annotate({ description: 'The skill to install where the source holds several.' })),
  ref: Schema.optionalKey(
    Schema.String.annotate({ description: "The branch or tag to install from; the source's default branch where left out." }),
  ),
  dryRun: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether to say what the install would pin, and write nothing: the answer is a SkillInstallPlan.',
    }),
  ),
  commit: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The commit the person was shown: the install is refused with a 409 where the ref names another commit now.',
    }),
  ),
}).annotate({ description: 'A skill to install from its source, whole, pinned at one commit; or, with dryRun, to look at first.' });
export type SkillInstall = typeof SkillInstall.Type;

/** What an install with `dryRun` answers: the skill's name and description, and what the lock would pin of it. */
export const SkillInstallPlan = Schema.Struct({
  name: Schema.String.annotate({ description: "The skill's name, as its SKILL.md says it." }),
  description: Schema.NullOr(Schema.String).annotate({ description: "The skill's description; null where its SKILL.md gives none." }),
  installed: SkillInstalled,
}).annotate({
  description: 'What installing a skill would pin: where it is from, the commit, its license and its digest. Nothing is written.',
});
export type SkillInstallPlan = typeof SkillInstallPlan.Type;

/** An update of an installed skill (`POST /api/skills/:name/update`). */
export const SkillUpdate = Schema.Struct({
  discardEdits: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether an edit made in the library may be written over; an edited skill is refused otherwise.',
    }),
  ),
  dryRun: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether to say what an update would do, and write nothing.' })),
}).annotate({ description: 'How to update an installed skill: whether to write over an edit, and whether to only look.' });
export type SkillUpdate = typeof SkillUpdate.Type;

/** What an update did, or on a dry run would do. */
export const SkillUpdated = Schema.Struct({
  name: Schema.String.annotate({ description: "The skill's name." }),
  kind: Schema.Literals(SKILL_UPDATE_KINDS).annotate({
    description:
      'What the update did or would do: nothing (current), only moved the pin (repinned), wrote the folder (updated), or was refused (edited, missing, gone).',
  }),
  from: Schema.String.annotate({ description: 'The commit the skill was pinned to.' }),
  to: Schema.String.annotate({ description: 'The commit the ref names now.' }),
  changed: Schema.Struct({
    added: Schema.Array(Schema.String).annotate({ description: 'The files the update adds.' }),
    removed: Schema.Array(Schema.String).annotate({ description: 'The files the update removes.' }),
    changed: Schema.Array(Schema.String).annotate({ description: 'The files the update changes.' }),
  }).annotate({ description: 'The files the update changes in the skill, by path.' }),
  edited: Schema.Array(Schema.String).annotate({ description: 'The files edited in the library since the install.' }),
}).annotate({ description: 'What updating an installed skill did, or would do: the commits it moves between and the files it changes.' });
export type SkillUpdated = typeof SkillUpdated.Type;
