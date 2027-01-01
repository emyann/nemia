/**
 * The Factory: a factory served as an object, which no namespace holds (it is the namespace its parts are in). Its `spec` is what its
 * record says — its volumes, the writable ones those it works on, the workflows it offers, its hires by `<workflow>/<step>`, its harness
 * settings,
 * whether its runs follow merged revisions, the template it was applied from — and its `status` what the controller
 * last observed of it: the generation it read, its conditions, the template's version its base holds, an upgrade waiting, its places a
 * harness does not trust now, and why its record does not read. Its `metadata.generation` counts the changes to its spec.
 *
 * Beside it, its sub-resources: its rules (`FactoryRules`), its instruction (`FactoryInstruction`) and the lines a person types for it
 * (`FactoryCommands`), with the bodies their writes are sent; and what its other writes are sent and answer: the factory written whole
 * (`FactoryWrite`), its places trusted again (`FactoryTrusted`) and its delete (`FactoryDeletion`, `factory-deletion.ts`). The rules and
 * the instruction share the Factory's `resourceVersion`, as a Kubernetes subresource shares its object's: a write of either moves it, as a
 * change of its spec or its status does.
 *
 * And the writes that name a template or a folder, with what each answers: a factory filed (`FactoryCreate`,
 * `FactoryCreated`, from a template where it names one), a hand-made one taken over by one (`FactoryAdoptWrite`, `FactoryAdopted`, or its
 * preview `FactoryAdoptPlan`), an upgrade filed (`FactoryUpgradeWrite`, `FactoryUpgraded`, or its preview `FactoryUpgradePlan`) and a
 * conflict's choice
 * (`FactoryResolveWrite`, `FactoryResolved`). A template travels as `TemplateGiven`: a builtin template by its name, any other packed as
 * `nemia template pack` packs it; a volume's path names a folder of the machine the api runs on, and a volume may be a git URL instead,
 * which that machine clones under its store. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { TriggerSpec } from './trigger.ts';
import { API_VERSION, ObjectMeta, describedNumber, listOf } from './meta.ts';
import { FactorySettings } from './factory-settings.ts';
import { FactoryStorage } from './storage.ts';
import { PackageFrom } from './template.ts';
import { Unwalled } from './wall.ts';
import { FactoryWritten } from './written.ts';
import { CATALOG_TRUSTS } from './words-catalog.ts';
import {
  ACCESS_MODES,
  FACTORY_CONDITION_REASONS,
  FACTORY_CONDITION_STATUSES,
  FACTORY_CONDITION_TYPES,
  PROPOSABLE_KINDS,
  PROPOSAL_PHASES,
  REVISIONS_POLICIES,
} from './words.ts';

/**
 * A folder or repository of the person's machine the factory reaches: its stored name, its path, whether steps only read it, and the git
 * URL it was cloned from where it was given by one. A writable volume is one the factory works on, a git repository its runs work in.
 */
export const FactoryVolume = Schema.Struct({
  name: Schema.optionalKey(Schema.String.annotate({ description: "The volume's stored name; absent where it was mounted without one." })),
  path: Schema.String.annotate({ description: 'The folder of the machine it mounts, by its whole path.' }),
  readOnly: Schema.Boolean.annotate({
    description: 'Whether steps only read the folder (:ro); a writable one (:rw) is a repository the factory works on.',
  }),
  origin: Schema.optionalKey(
    Schema.String.annotate({ description: 'The git URL the folder was cloned from; absent where it was given by its path.' }),
  ),
  claudeMd: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: "Whether the volume's CLAUDE.md files reach the factory's sessions; absent is off.",
    }),
  ),
  skills: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "Whether the skills of the volume's .claude/skills are offered to runs: a repository's to the runs that work in it, a read-only volume's to every run; absent is on.",
    }),
  ),
  dependencySkills: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        "Paths from the volume's folder, `*` within one name, under which its dependencies ship skills; absent or empty declares none.",
    }),
  ),
});
export type FactoryVolume = typeof FactoryVolume.Type;

/** An add-on a factory has: its name, where it is read, and the version and digest it is pinned to. */
const FactoryAddOn = Schema.Struct({
  name: Schema.String.annotate({ description: "The add-on's name." }),
  source: Schema.String.annotate({
    description: "Where the add-on is read: a path, a builtin add-on's name, or <name>@<catalog> for one taken from a catalog.",
  }),
  version: Schema.String.annotate({ description: 'The version it is pinned to.' }),
  digest: Schema.String.annotate({ description: 'The digest of its files at that version.' }),
  as: Schema.optionalKey(
    Schema.String.annotate({
      description: "The name a workflow block taken alone has in the factory, where it is not the block's own; absent otherwise.",
    }),
  ),
  from: Schema.optionalKey(
    Schema.Struct({
      repository: Schema.String.annotate({ description: 'The repository the add-on was taken from.' }),
      path: Schema.String.annotate({ description: "The add-on's folder in the repository." }),
      commit: Schema.String.annotate({ description: 'The commit it is pinned to.' }),
    }).annotate({
      description:
        'Where an add-on taken from a catalog is read: its repository, its folder and the commit; absent for one of Nemia or a folder.',
    }),
  ),
});

/** An add-on an upgrade attaches (`to` alone), detaches (`from` alone) or moves from a version to another, under a new name or not. */
const AddOnMove = Schema.Struct({
  name: Schema.String.annotate({ description: "The add-on's name." }),
  from: Schema.optionalKey(Schema.String.annotate({ description: 'The version the factory has; absent where it is attached.' })),
  to: Schema.optionalKey(Schema.String.annotate({ description: 'The version wanted; absent where it is detached.' })),
  was: Schema.optionalKey(
    Schema.String.annotate({ description: 'The name the factory has it under, where the version wanted renamed it; absent otherwise.' }),
  ),
  programs: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        from: Schema.String.annotate({ description: 'The name the factory has the program under.' }),
        to: Schema.String.annotate({ description: 'The name it has at the version wanted.' }),
      }),
    ).annotate({ description: 'Its programs the version wanted renamed; absent where it renamed none.' }),
  ),
  settings: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        from: Schema.String.annotate({ description: 'The setting the factory holds that gave way.' }),
        to: Schema.String.annotate({ description: 'The setting that takes its place.' }),
        value: Schema.optionalKey(
          Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]).annotate({
            description: 'The value carried to the new setting; absent where it is left as it is held, or at its default.',
          }),
        ),
        says: Schema.optionalKey(
          Schema.String.annotate({ description: 'What the add-on says of the change, in a sentence; absent where nothing.' }),
        ),
      }),
    ).annotate({ description: 'The settings the factory holds that gave way to others; absent where none did.' }),
  ),
  as: Schema.optionalKey(
    Schema.String.annotate({
      description: "The name its workflow takes in the factory, where it is not the block's own; absent otherwise.",
    }),
  ),
  trust: Schema.optionalKey(
    Schema.Literals(CATALOG_TRUSTS).annotate({
      description:
        'The trust label the person gave the catalog it is taken from: official, trusted or unreviewed; absent for one of Nemia or a folder.',
    }),
  ),
  when: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The settings the factory held that the template version's declaration picked it by, as key=value words; empty where the entry has no condition; absent where it was asked for.",
    }),
  ),
});

/** Whether the factory was made from no template and takes its first add-ons: present, and true, only then. */
const FirstAddOns = Schema.optionalKey(
  Schema.Literal(true).annotate({
    description: 'True where the factory was made from no template and takes its first add-ons, keeping what it had; absent otherwise.',
  }),
);

/** The triggers the workflows an upgrade brings suggest, each as a person writes it to accept it; absent where none suggests any. */
const SuggestedTriggers = Schema.optionalKey(
  Schema.Array(
    Schema.Struct({
      name: Schema.String.annotate({
        description:
          'The name to accept it by, as `accept` and `decline` give it; a time start is named by its workflow, the cards by `<workflow>-cards`.',
      }),
      spec: TriggerSpec,
      accepted: Schema.optionalKey(
        Schema.Literal(true).annotate({ description: 'True where the factory accepts it with this upgrade; absent otherwise.' }),
      ),
    }),
  ).annotate({
    description:
      'The starts the workflows it brings suggest. One is written only where the upgrade accepts it by name, in the same filing as the workflow; absent where none is suggested.',
  }),
);

/** One thing the steps and workflows an upgrade brings rely on that no package carries. */
const ReliedOn = Schema.Struct({
  kind: Schema.Literals(['repository', 'server', 'need']).annotate({
    description: 'What it is: a repository to work on, an MCP server a session loads, or a need of the machine a workflow declares.',
  }),
  name: Schema.String.annotate({ description: "The server's or the need's name; `repository` for a repository." }),
  workflows: Schema.Array(Schema.String).annotate({ description: 'The workflows that rely on it.' }),
  has: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether the factory has it now; absent for a need, which is checked once the workflow is in the factory.',
    }),
  ),
  message: Schema.optionalKey(Schema.String.annotate({ description: 'What a need is, in its words; absent for the others.' })),
});

/** A list of lines of what an upgrade installs, each said as a person reads it. */
const InstallLines = (description: string) => Schema.Array(Schema.String).annotate({ description });

/**
 * What an upgrade installs beyond what the factory had, worked out from the files before and after, never from an author's words: what
 * the person approves before it is written.
 */
const Installs = Schema.Struct({
  runs: InstallLines('What it runs on the machine that the factory did not: each carried file, program and step command new or changed.'),
  roles: InstallLines(
    "The roles and bindings it gives, new or changed: what it can do in Nemia. One that sets the factory's Secrets says so.",
  ),
  servers: InstallLines('The MCP servers its sessions load that no session of the factory loaded.'),
  secrets: InstallLines(
    'The keys of Secrets its steps, checks and programs newly name, each as `<workflow>/<step>: secret <name>/<key> as <VARIABLE>`, a check named after its step, and a program as `program <name>`.',
  ),
  steps: InstallLines('The steps it adds, changes or removes, each as `<verb> <workflow>/<step>`.'),
  reads: InstallLines('The agents that read new text: of their own, or of a step they are hired into.'),
  settings: InstallLines('The settings it adds, each `<key>=<value>` as it renders with them.'),
}).annotate({
  description: 'What it installs beyond what the factory had, for the person to approve; absent where it installs nothing new.',
});

/** The add-ons an upgrade attaches, detaches or moves, absent where it changes none. */
const AddOnMoves = Schema.optionalKey(
  Schema.Array(AddOnMove).annotate({ description: 'The add-ons it attaches, detaches or moves; absent where it changes none.' }),
);

/**
 * The template a factory was applied from: its source (a path, or a builtin template's name), the version wanted, and the add-ons that
 * extend it.
 */
export const FactoryTemplate = Schema.Struct({
  source: Schema.String.annotate({
    description: "The template's source: a path, a builtin template's name, or <name>@<catalog> for one a catalog lists.",
  }),
  version: Schema.String.annotate({ description: 'The version of the template wanted.' }),
  from: Schema.optionalKey(PackageFrom),
  addOns: Schema.optionalKey(
    Schema.Array(FactoryAddOn).annotate({ description: 'The add-ons that extend it, in the order they are assembled; absent for none.' }),
  ),
  accepts: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: 'The suggested starts the factory accepted, by the names an upgrade plan gives them; absent for none.',
    }),
  ),
  acceptedAt: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.String).annotate({
      description: 'When the factory accepted each start, by the same names, as a time; a time start begins from it.',
    }),
  ),
});
export type FactoryTemplate = typeof FactoryTemplate.Type;

/** A factory's harness settings, by harness, each a record of the settings its record names, as the record holds them. */
export const HarnessSettings = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown));
export type HarnessSettings = typeof HarnessSettings.Type;

/**
 * What a factory's record says: its volumes, the folders and repositories it reaches, its writable ones those it works on; the workflows it
 * offers, absent on the default factory, which offers every workflow
 * found; its hires, `<workflow>/<step>` to an agent's name; and, where its record names them, its harness settings, its
 * revisions policy, the template it was applied from, and its cost line per
 * workflow: the dollars a run of that workflow should stay under, all tries and rounds included (absent where it sets none); and the
 * repository each workflow it attaches works on, by the workflow's name to the repository's folder name, absent where it names
 * none: a workflow it names none for works on its only repository; and the values each label key
 * it names takes (`labelValues`), absent where it names none: a label of such a key, written with another value, is refused; and the label
 * keys every card carries (`requiredLabels`), absent where it names none: a card that lacks one is written all the same and answers it.
 */
export const FactorySpec = Schema.Struct({
  workflows: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: 'The workflows it offers, by name; absent on the default factory, which offers every workflow found.',
    }),
  ),
  hires: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'Its hires, each a `<workflow>/<step>` to the name of the agent hired for it.',
  }),
  volumes: Schema.Array(FactoryVolume).annotate({
    description: 'The folders and repositories it reaches, each read-only or writable: a writable one is a repository it works on.',
  }),
  harnessSettings: Schema.optionalKey(
    HarnessSettings.annotate({
      description:
        'Its harness settings, by harness, each a record of the settings its record names: for claude, attribution, autoMode (allow and environment, the lines auto mode reads), includeGitInstructions and language; absent where its record names none.',
    }),
  ),
  revisions: Schema.optionalKey(
    Schema.Literals(REVISIONS_POLICIES).annotate({
      description: 'Whether its runs follow merged revisions or keep the ones they started on; absent where its record names none.',
    }),
  ),
  settings: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Number, Schema.Boolean])).annotate({
      description:
        'The values of its settings, each a name to its string, number or boolean value, the same for every run in it; a setting it holds no value for takes its declared default; absent where it holds none.',
    }),
  ),
  template: Schema.optionalKey(
    FactoryTemplate.annotate({ description: 'The template it was applied from; absent on a hand-made factory.' }),
  ),
  access: Schema.optionalKey(
    Schema.Literals(ACCESS_MODES).annotate({
      description: 'What it does with a call no role grants: record it, or refuse it; absent where it records, as every factory starts.',
    }),
  ),
  costLines: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Finite).annotate({
      description:
        "The dollars a run of each workflow should stay under, all tries and rounds included, by the workflow's name; absent where it sets none.",
    }),
  ),
  workflowRepos: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.String).annotate({
      description:
        "The repository each workflow it attaches works on, by the workflow's name to the repository's folder name; absent where it names none.",
    }),
  ),
  labelValues: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Array(Schema.String)).annotate({
      description:
        'The values each label key it names takes on its cards and runs: a label of such a key given another value is refused where it is written; absent where it names none.',
    }),
  ),
  requiredLabels: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'The label keys every card of it carries: a card filed or labelled without one is written all the same and answers it as missing; absent where it names none.',
    }),
  ),
  radius: Schema.optionalKey(
    Schema.Struct({
      agentFacing: Schema.Array(Schema.String).annotate({
        description: 'Globs of the files its agents read as instructions; a change to one is listed as agent-facing.',
      }),
      checkAffecting: Schema.Array(Schema.String).annotate({
        description: 'Globs of the files that change what its checks judge; a change to one is listed and read in full.',
      }),
      lessons: Schema.Array(Schema.String).annotate({
        description: 'Globs of the files that keep what was learned; a change to one is counted as a lesson.',
      }),
    }).annotate({
      description: 'The files a branch changes that its team wants shown at decide, by glob; absent where its record names none.',
    }),
  ),
  firstWorkflow: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The workflow a first card on this factory runs in; absent where its record names none.',
    }),
  ),
}).annotate({
  description: "What the factory's record says: its volumes, workflows, hires, settings, template and cost lines.",
});
export type FactorySpec = typeof FactorySpec.Type;

/**
 * A condition of a templated factory, as Kubernetes words one: its type, `True` or `False`, a reason in one word, a sentence, and when
 * its status last changed (absent on a status written before it was kept).
 */
export const FactoryCondition = Schema.Struct({
  type: Schema.Literals(FACTORY_CONDITION_TYPES).annotate({ description: 'What the condition is about.' }),
  status: Schema.Literals(FACTORY_CONDITION_STATUSES).annotate({ description: 'Whether it holds: True or False.' }),
  reason: Schema.Literals(FACTORY_CONDITION_REASONS).annotate({ description: 'Why it has this status, in one word.' }),
  message: Schema.String.annotate({ description: 'A sentence saying it in words.' }),
  lastTransitionTime: Schema.optionalKey(
    Schema.String.annotate({
      description: 'When its status last changed, as an ISO 8601 time; absent on a status written before it was kept.',
    }),
  ),
});
export type FactoryCondition = typeof FactoryCondition.Type;

/** A side of an upgrade's conflict: its text, cut, or null where that side has none. */
const Side = Schema.NullOr(Schema.String);

/**
 * The proposal a conflict's resolution waits on, where a proposal resolves it (a text file directly in a workflow's folder): its name and
 * its phase now, null where the store holds it no more.
 */
const ConflictProposal = Schema.Struct({
  name: Schema.String.annotate({ description: "The proposal's name." }),
  phase: Schema.NullOr(Schema.Literals(PROPOSAL_PHASES)).annotate({ description: 'Its phase now; null where the store holds it no more.' }),
});

/**
 * An upgrade waiting on the person: the version it is from and to, and each conflict still without a choice, its sides cut, with the
 * proposal its resolution waits on where one was made.
 */
export const FactoryUpgrade = Schema.Struct({
  from: Schema.String.annotate({ description: 'The version the factory is upgrading from.' }),
  to: Schema.String.annotate({ description: 'The version it is upgrading to.' }),
  conflicts: Schema.Array(
    Schema.Struct({
      at: Schema.String.annotate({ description: 'The address of the conflicting file.' }),
      base: Side.annotate({ description: 'The text of the common base, cut; null where it has none.' }),
      ours: Side.annotate({ description: "The text of the factory's side, cut; null where it has none." }),
      theirs: Side.annotate({ description: "The text of the template's side, cut; null where it has none." }),
      message: Schema.optionalKey(
        Schema.String.annotate({
          description: 'Why the merge asks a choice here where it would have taken a side; absent for a plain conflict.',
        }),
      ),
      proposal: Schema.optionalKey(
        ConflictProposal.annotate({ description: 'The proposal its resolution waits on; absent where none was made.' }),
      ),
    }),
  ).annotate({ description: 'Each conflict still without a choice, its sides cut.' }),
});
export type FactoryUpgrade = typeof FactoryUpgrade.Type;

/**
 * A place of the factory a harness does not trust now: the place, the harness by the name a person reads, what is withheld from the
 * place's own settings meanwhile, and why no trust can be kept for it, where none can.
 */
export const FactoryUntrusted = Schema.Struct({
  place: Schema.String.annotate({ description: 'The place of the factory that is not trusted.' }),
  harness: Schema.String.annotate({ description: 'The harness, by the name a person reads.' }),
  withheld: Schema.String.annotate({ description: "What is withheld from the place's own settings meanwhile." }),
  never: Schema.optionalKey(Schema.String.annotate({ description: 'Why no trust can be kept for the place; absent where one can.' })),
});
export type FactoryUntrusted = typeof FactoryUntrusted.Type;

/**
 * What the controller last observed of the factory: the generation of its spec it read (`observedGeneration`), its conditions (none on a
 * factory filed by hand, and before its first render), the template's version its base holds (`applied`), the upgrade waiting on the
 * person, its places a harness does not trust now, and why its record does not read (`error`, absent on a factory that reads).
 */
export const FactoryStatus = Schema.Struct({
  observedGeneration: Schema.optionalKey(describedNumber('The generation of the spec the controller last read.')),
  conditions: Schema.Array(FactoryCondition).annotate({
    description: 'Its conditions; none on a factory filed by hand and before its first render.',
  }),
  applied: Schema.optionalKey(Schema.String.annotate({ description: "The template's version its base holds." })),
  upgrade: Schema.optionalKey(FactoryUpgrade.annotate({ description: 'The upgrade waiting on the person.' })),
  untrusted: Schema.Array(FactoryUntrusted).annotate({ description: 'Its places a harness does not trust now.' }),
  error: Schema.optionalKey(Schema.String.annotate({ description: 'Why its record does not read; absent on a factory that reads.' })),
  settings: Schema.optionalKey(FactorySettings),
  storage: Schema.optionalKey(
    FactoryStorage.annotate({
      description:
        "What its runs hold on the disk together, and the largest of them, answered where ?include=storage asks it. The runtime's own files, its journals and its sessions' output, are left out.",
    }),
  ),
}).annotate({
  description:
    'What the controller last observed of the factory: its conditions, the template version applied, an upgrade waiting, its untrusted places, and why its record does not read.',
});
export type FactoryStatus = typeof FactoryStatus.Type;

/** A factory, as an object; a write's answer says what it wrote (`written`). */
export const Factory = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Factory').annotate({
    description: 'What the object is: a Factory, a team of workflows working on its repositories.',
  }),
  metadata: ObjectMeta,
  spec: FactorySpec,
  status: FactoryStatus,
  written: Schema.optionalKey(FactoryWritten),
});
export type Factory = typeof Factory.Type;

/**
 * A factory written whole (`PUT /api/factories/<name>`, what `nemia apply` sends): its spec as it is to be, and the `resourceVersion` it
 * was read at, which makes the write refused where the factory has changed since (absent: the last writer wins). A write makes no
 * factory, and changes none of its hires, volumes, template or access mode: each has its own object or verb.
 */
export const FactoryWrite = Schema.Struct({
  metadata: Schema.Struct({
    resourceVersion: Schema.optionalKey(
      Schema.String.annotate({ description: 'The version the factory was read at; the write is refused where it has changed since.' }),
    ),
  }).annotate({ description: 'The version the factory was read at.' }),
  spec: FactorySpec.annotate({ description: 'The spec of the factory as it is to be.' }),
});
export type FactoryWrite = typeof FactoryWrite.Type;

/** A page of the factories, the default one first. */
export const FactoryList = listOf('Factory', Factory);
export type FactoryList = typeof FactoryList.Type;

/**
 * A factory's rules: the factory, the file they are kept in, their words (null where none are kept), why that file does not read (null
 * where it does), whether a delete removed them, and the revision of them a run resolves, where one is kept.
 */
export const FactoryRules = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  file: Schema.String.annotate({ description: 'The file its rules are kept in.' }),
  words: Schema.NullOr(Schema.String).annotate({ description: 'The rules, as text; null where none are kept.' }),
  error: Schema.NullOr(Schema.String).annotate({ description: 'Why that file does not read; null where it does.' }),
  removed: Schema.optionalKey(
    Schema.Boolean.annotate({ description: 'Whether a delete removed the rules; present on the answer of a delete.' }),
  ),
  revision: Schema.optionalKey(
    Schema.String.annotate({ description: 'The revision of the rules a run resolves; absent where none is kept.' }),
  ),
});
export type FactoryRules = typeof FactoryRules.Type;

/**
 * What was asked for one place of a factory as its trust was asked again: the harness by the name a person reads, the folder the harness
 * keeps its trust under, what the trust grants, how to take it back, whether it was written now and why it could not be (null where it
 * was or where it was given already); or that the place was not asked at all, and why (`unasked`).
 */
export const FactoryPlaceTrust = Schema.Union([
  Schema.Struct({
    place: Schema.String.annotate({ description: 'The place of the factory the trust was asked for.' }),
    harness: Schema.String.annotate({ description: 'The harness, by the name a person reads.' }),
    folder: Schema.String.annotate({ description: 'The folder the harness keeps its trust under.' }),
    grants: Schema.String.annotate({ description: 'What the trust grants.' }),
    back: Schema.String.annotate({ description: 'How to take the trust back.' }),
    wrote: Schema.Boolean.annotate({ description: 'Whether the trust was written now.' }),
    refused: Schema.NullOr(Schema.String).annotate({
      description: 'Why the trust could not be written; null where it was, or where it was given already.',
    }),
  }),
  Schema.Struct({
    place: Schema.String.annotate({ description: 'The place of the factory that was not asked.' }),
    unasked: Schema.String.annotate({ description: 'Why the place was not asked at all.' }),
  }),
]);
export type FactoryPlaceTrust = typeof FactoryPlaceTrust.Type;

/** A factory's places trusted again (`POST …/trust`): the factory, and what was asked for each place, one a harness that keeps a trust. */
export const FactoryTrusted = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory whose places were trusted again (nemia factory trust).' }),
  trusts: Schema.Array(FactoryPlaceTrust).annotate({
    description:
      'What was asked for each place of the factory: the harness, the folder its trust is kept under, what it grants and how to take it back, or why the place was not asked.',
  }),
});
export type FactoryTrusted = typeof FactoryTrusted.Type;

/**
 * A factory's instruction: the factory, the path its file names (null for none), whether the store keeps it, the file it is read from,
 * its words (null where none), why the file there does not read (null where it does), whether the store keeps text for it, and, on the
 * answer of a delete of that text alone, whether there was any to take off (`removed`).
 */
export const FactoryInstruction = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  path: Schema.NullOr(Schema.String).annotate({ description: 'The path its file names for the instruction; null for none.' }),
  store: Schema.Boolean.annotate({ description: 'Whether the store keeps the instruction.' }),
  file: Schema.String.annotate({ description: 'The file it is read from.' }),
  words: Schema.NullOr(Schema.String).annotate({ description: 'The instruction, as text; null where none.' }),
  error: Schema.NullOr(Schema.String).annotate({ description: 'Why the file there does not read; null where it does.' }),
  stored: Schema.Boolean.annotate({ description: 'Whether the store keeps text for it.' }),
  removed: Schema.optionalKey(
    Schema.Boolean.annotate({ description: 'Whether a delete of the stored text alone had any to take off; present on that answer.' }),
  ),
});
export type FactoryInstruction = typeof FactoryInstruction.Type;

/** Where a factory's instruction is kept (`place` of `PUT …/words`): a file in its first folder, by its path, or the store. */
export const FactoryInstructionPlace = Schema.Union([
  Schema.Struct({
    path: Schema.String.annotate({ description: "The path of a file in the factory's first folder that holds the instruction." }),
  }),
  Schema.Struct({ store: Schema.Literal(true).annotate({ description: 'True: the store keeps the instruction.' }) }),
]);
export type FactoryInstructionPlace = typeof FactoryInstructionPlace.Type;

/** A factory's words, rules and instruction, read together (`GET …/words`), and the part a write changed (`PUT …/words`). */
export const FactoryWords = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  rules: FactoryRules.annotate({ description: "The factory's rules, as they read now; `removed` is on them where a write cleared them." }),
  instruction: FactoryInstruction.annotate({
    description: "The factory's instruction, as it reads now; `removed` is on it where a write cleared the text the store keeps.",
  }),
});
export type FactoryWords = typeof FactoryWords.Type;

/**
 * One part of a factory's words written (`PUT …/words`): exactly one of its keys. Null clears the part: the rules, the text the store
 * keeps for the instruction, or where the instruction is kept (it then reads NEMIA.md in the first folder again).
 */
export const FactoryWordsWrite = Schema.Struct({
  rules: Schema.optionalKey(
    Schema.NullOr(Schema.String).annotate({ description: 'The rules every agent hired into the factory is told; null removes them.' }),
  ),
  instruction: Schema.optionalKey(
    Schema.NullOr(Schema.String).annotate({ description: "The text the store keeps for the factory's instruction; null removes it." }),
  ),
  place: Schema.optionalKey(
    Schema.NullOr(FactoryInstructionPlace).annotate({
      description:
        "Where the factory's instruction is kept: { path } a file in its first folder, { store: true } the store, or null for NEMIA.md again.",
    }),
  ),
});
export type FactoryWordsWrite = typeof FactoryWordsWrite.Type;

/**
 * The lines a person types for a factory: a workflow attached, its file removed and filed again, a workflow scheduled, its places
 * trusted again, a volume mounted, a card trigger written; and, by name, the line that takes back each schedule (by its workflow) and
 * each volume (by its stored name).
 */
export const FactoryCommands = Schema.Struct({
  attach: Schema.String.annotate({ description: 'The line that attaches a workflow to the factory.' }),
  rm: Schema.String.annotate({ description: "The line that removes the factory's record." }),
  add: Schema.String.annotate({ description: 'The line that files the factory again.' }),
  schedule: Schema.String.annotate({ description: 'The line that schedules one of its workflows.' }),
  trust: Schema.String.annotate({ description: "The line that asks its places' trust again." }),
  volume: Schema.String.annotate({ description: 'The line that mounts a volume for its local steps.' }),
  trigger: Schema.String.annotate({ description: 'The line that writes a card trigger of the factory, by its name.' }),
  unschedule: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'The line that takes back each schedule, by its workflow.',
  }),
  volumeRm: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'The line that takes back each volume, by its stored name.',
  }),
  follow: Schema.optionalKey(
    Schema.Struct({
      host: Schema.String.annotate({ description: 'The host the factory follows, as its template declares it (whenOrigin).' }),
      setting: Schema.String.annotate({
        description: "The template's boolean setting, or the add-on it starts with, that follows the host.",
      }),
      line: Schema.String.annotate({
        description: 'The line that previews the factory following the host, which prints the line that files it.',
      }),
    }).annotate({
      description:
        "How the factory comes to work as a clone of its template's followed host would: absent where its template declares nothing that follows one.",
    }),
  ),
  home: Schema.optionalKey(
    Schema.String.annotate({
      description: "The line that opens a person's own session in the factory's home; absent where the factory has no home.",
    }),
  ),
});
export type FactoryCommands = typeof FactoryCommands.Type;

/**
 * The lines of every factory by name (`FactoryCommands`), the default factory among them, in the order the factories list gives.
 */
export const AllFactoryCommands = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      name: Schema.String.annotate({ description: "The factory's name." }),
      commands: FactoryCommands.annotate({
        description: 'The lines a person types for the factory, as its own commands read answers them.',
      }),
    }).annotate({ description: "One factory's name and its command lines." }),
  ).annotate({ description: "Every factory's command lines, in the order the factories list gives." }),
});
export type AllFactoryCommands = typeof AllFactoryCommands.Type;

/**
 * A template as a request gives it: a builtin's name (`{ name }`), a folder or archive packed as `nemia template pack` packs one, in
 * base64 (`{ archive }`), or a folder or archive of the api's machine by its whole path, read again on every pass (`{ path }`).
 */
export const TemplateGiven = Schema.Union([
  Schema.Struct({
    name: Schema.String.annotate({ description: "A builtin template's name, or <name>@<catalog> for a package a catalog lists." }),
  }),
  Schema.Struct({
    archive: Schema.String.annotate({ description: 'A folder or archive packed as `nemia template pack` packs one, in base64.' }),
  }),
  Schema.Struct({
    path: Schema.String.annotate({ description: "A folder or archive of the api's machine, by its whole path, read again on every pass." }),
  }),
]);
export type TemplateGiven = typeof TemplateGiven.Type;

/**
 * A factory filed (`POST /api/factories`): its name, its volumes, none or several, each a folder of the machine the api runs on by its
 * whole path or a git URL that machine clones under its store, marked `:ro` or `:rw` as `nemia apply -f volume.yaml -n
 * <factory>` spells it, and, with
 * `noTrust`, its writable volumes left untrusted; made from `template` where one is given, its settings as `--set` words (`sets`). A
 * volume refused is refused by the verb, in the command line's words.
 */
export const FactoryCreate = Schema.Struct({
  name: Schema.String.annotate({ description: 'The name of the factory to file.' }),
  volumes: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'Its volumes, each a folder of the machine the api runs on by its whole path, or a git URL that machine clones, marked :ro or :rw.',
    }),
  ),
  template: Schema.optionalKey(TemplateGiven.annotate({ description: 'The template to make the factory from; none files it by hand.' })),
  sets: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: "The template's settings as `--set` words, `<key>=<value>`; asked only with a template.",
    }),
  ),
  noTrust: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether to leave its places untrusted.' })),
  plan: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The digest its preview printed: a template a catalog lists, or one that brings a role that sets the factory's Secrets, is made only by the plan previewed.",
    }),
  ),
});
export type FactoryCreate = typeof FactoryCreate.Type;

/**
 * The preview of a factory made from a template (`?dryRun=All` on `POST /api/factories`): the template and where it is pinned, what it
 * installs on the machine, the trust label of the catalog it comes from, the plan's digest and the line that makes the factory.
 */
export const FactoryAddPlan = Schema.Struct({
  kind: Schema.Literal('add').annotate({ description: 'Which preview this is: a factory made from a template.' }),
  name: Schema.String.annotate({ description: 'The factory to make.' }),
  template: FactoryTemplate.annotate({
    description: 'The template it is made from: its source, its version and, from a catalog, its commit.',
  }),
  installs: Installs,
  trust: Schema.optionalKey(
    Schema.Literals(CATALOG_TRUSTS).annotate({
      description: 'The trust label the person gave the catalog the template comes from; absent where it comes from none held.',
    }),
  ),
  personOnly: Schema.optionalKey(
    Schema.Literal(true).annotate({
      description:
        "True where only a person makes the factory, since the template runs code from a catalog nobody vouched for, or brings a role that sets the factory's Secrets; absent otherwise.",
    }),
  ),
  digest: Schema.String.annotate({ description: "The plan's digest." }),
  line: Schema.String.annotate({ description: "The line that makes the factory, with the plan's digest." }),
});
export type FactoryAddPlan = typeof FactoryAddPlan.Type;

/**
 * What a filing answers: the factory, its volumes, its record's key, and what was asked for each of its places' trust; where it was made
 * from a template, the template, where it is read, and the tree it runs from.
 */
export const FactoryCreated = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory filed.' }),
  volumes: Schema.Array(FactoryVolume).annotate({ description: 'Its volumes, none where it was filed with none.' }),
  file: Schema.String.annotate({ description: "Its record's key." }),
  template: Schema.optionalKey(
    FactoryTemplate.annotate({ description: 'The template it was made from; absent where it was filed by hand.' }),
  ),
  place: Schema.optionalKey(Schema.String.annotate({ description: 'Where the template is read; absent where it was filed by hand.' })),
  tree: Schema.optionalKey(Schema.String.annotate({ description: 'The tree it runs from; absent where it was filed by hand.' })),
  trusts: Schema.Array(FactoryPlaceTrust).annotate({ description: "What was asked for each of its places' trust." }),
});
export type FactoryCreated = typeof FactoryCreated.Type;

/**
 * A hand-made factory taken over by a template (`POST /api/factories/<factory>/adopt`): the template, its settings as `--set` words,
 * and the digest of the plan its preview printed (`plan`); the template or the plan left out refused by the verb, in its words.
 */
export const FactoryAdoptWrite = Schema.Struct({
  template: Schema.optionalKey(TemplateGiven.annotate({ description: 'The template that takes the factory over.' })),
  sets: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: "The template's settings as `--set` words, `<key>=<value>`." }),
  ),
  plan: Schema.optionalKey(Schema.String.annotate({ description: 'The digest of the plan its preview printed.' })),
});
export type FactoryAdoptWrite = typeof FactoryAdoptWrite.Type;

/** What a takeover wrote: the factory, its record's key, the template it is now made from, and the tree it runs from. */
export const FactoryAdopted = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory taken over.' }),
  file: Schema.String.annotate({ description: "Its record's key." }),
  template: FactoryTemplate.annotate({ description: 'The template it is now made from.' }),
  tree: Schema.String.annotate({ description: 'The tree it runs from.' }),
});
export type FactoryAdopted = typeof FactoryAdopted.Type;

/** Which side a cleanly merged file's change came from: the template's, the factory's, or both alike. */
export const MERGED_FROM = ['template', 'factory', 'both'] as const;

/** Whether an upgrade's merge has a common base, or none (a switch onto a template of another name). */
export const MERGE_BASES = ['common', 'none'] as const;

/** How a takeover changes one step's hire: hired by the template only, by the factory only, or by both, apart. */
export const HIRE_CHANGE_KINDS = ['added', 'dropped', 'changed'] as const;

/** A conflict of an upgrade's merge: its address, and each side's text, null where that side has none. */
const MergeConflict = Schema.Struct({
  at: Schema.String.annotate({ description: 'The address of the conflicting file.' }),
  base: Side.annotate({ description: 'The text of the common base; null where it has none.' }),
  ours: Side.annotate({ description: "The text of the factory's side; null where it has none." }),
  theirs: Side.annotate({ description: "The text of the template's side; null where it has none." }),
  message: Schema.optionalKey(
    Schema.String.annotate({
      description: 'Why the merge asks a choice here where it would have taken a side; absent for a plain conflict.',
    }),
  ),
});

/**
 * The preview of a templated factory's upgrade: the factory, the version its base holds (absent where no status names it) and the one
 * wanted, what merges cleanly and from which side, each conflict, the line that files it with the plan's digest and the settings it
 * drops, and, onto a template of another name, the switch.
 */
export const FactoryUpgradePlan = Schema.Struct({
  kind: Schema.Literal('upgrade').annotate({ description: 'Which preview this is: the upgrade of a templated factory.' }),
  name: Schema.String.annotate({ description: 'The factory.' }),
  from: Schema.optionalKey(Schema.String.annotate({ description: 'The version its base holds; absent where no status names it.' })),
  to: Schema.String.annotate({ description: 'The version wanted.' }),
  merge: Schema.Struct({
    base: Schema.Literals(MERGE_BASES).annotate({
      description: 'Whether the merge has a common base, or none (a switch onto a template of another name).',
    }),
    merged: Schema.Array(
      Schema.Struct({
        at: Schema.String.annotate({ description: 'The address of the file merged cleanly.' }),
        from: Schema.Literals(MERGED_FROM).annotate({
          description: "Which side the file's change came from: the template's, the factory's, or both alike.",
        }),
      }),
    ).annotate({ description: 'The files that merge cleanly, each with the side its change came from.' }),
    conflicts: Schema.Array(MergeConflict).annotate({ description: 'Each conflict of the merge.' }),
  }).annotate({ description: "What the merge of the template's files and the factory's does." }),
  next: Schema.Struct({
    line: Schema.String.annotate({ description: "The line that files the upgrade, with the plan's digest." }),
    digest: Schema.String.annotate({ description: "The plan's digest." }),
    dropped: Schema.Array(Schema.String).annotate({ description: 'The settings the upgrade drops.' }),
    removed: Schema.optionalKey(
      Schema.Array(Schema.String).annotate({
        description: 'The settings the template version declares removed, which the upgrade drops.',
      }),
    ),
  }).annotate({ description: 'The line that files this upgrade, the plan it holds to and the settings it drops.' }),
  switched: Schema.optionalKey(
    Schema.Struct({
      from: Schema.String.annotate({ description: 'The name of the template the factory is made from.' }),
      to: Schema.String.annotate({ description: 'The name of the template it switches onto.' }),
    }).annotate({ description: 'The switch onto a template of another name; absent where the template stays.' }),
  ),
  addOns: AddOnMoves,
  first: FirstAddOns,
  suggests: SuggestedTriggers,
  relies: Schema.optionalKey(
    Schema.Array(ReliedOn).annotate({
      description: 'What the steps and workflows it brings rely on, and whether the factory has it; absent where they rely on nothing.',
    }),
  ),
  installs: Schema.optionalKey(Installs),
  personOnly: Schema.optionalKey(
    Schema.Literal(true).annotate({
      description:
        "True where only a person files the upgrade, since it takes code to run from a catalog nobody vouched for, or brings a role that sets the factory's Secrets; absent otherwise.",
    }),
  ),
  unwalled: Unwalled,
  rewrites: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        "The files of the factory's tree in which the upgrade writes a renamed program's new name for its old one; absent where it writes none.",
    }),
  ),
  breaks: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'What the merge would break once written, a line each: a workflow that would not load, a file that still names a closeout field the version removed, or a binding that names a program the factory has not. The upgrade is then held with MergeBreaks, the tree left as it is; absent where nothing breaks or a conflict waits first.',
    }),
  ),
});
export type FactoryUpgradePlan = typeof FactoryUpgradePlan.Type;

/**
 * The preview of a hand-made factory's takeover by a template: what it keeps, the workflows added, dropped and kept, each hire changed,
 * the revisions policy before and after, the store's rules no longer read (their file, null where they hold no words), its runs waiting
 * or in flight and the policy they follow after, each card and schedule it would strand, and the settings it drops; with what the
 * template installs, whether only a person takes the factory over, the plan's digest and the adopt line.
 */
export const FactoryAdoptPlan = Schema.Struct({
  kind: Schema.Literal('adopt').annotate({ description: 'Which preview this is: the takeover of a hand-made factory.' }),
  plan: Schema.Struct({
    factory: Schema.String.annotate({ description: 'The factory.' }),
    kept: Schema.Struct({
      schedules: Schema.Array(Schema.String).annotate({ description: 'The schedules it keeps.' }),
      instruction: Schema.Boolean.annotate({ description: 'Whether it keeps its instruction.' }),
      volumes: Schema.Array(Schema.String).annotate({ description: 'The volumes it keeps.' }),
      settings: Schema.Array(Schema.String).annotate({ description: 'The harness settings it keeps.' }),
    }).annotate({ description: 'What the factory keeps through the takeover.' }),
    workflows: Schema.Struct({
      added: Schema.Array(Schema.String).annotate({ description: 'The workflows the takeover adds.' }),
      dropped: Schema.Array(Schema.String).annotate({ description: 'The workflows the takeover drops.' }),
      kept: Schema.Array(Schema.String).annotate({ description: 'The workflows it keeps.' }),
    }).annotate({ description: 'The workflows the takeover adds, drops and keeps.' }),
    hires: Schema.Array(
      Schema.Struct({
        step: Schema.String.annotate({ description: 'The step whose hire changes, as `<workflow>/<step>`.' }),
        kind: Schema.Literals(HIRE_CHANGE_KINDS).annotate({
          description: 'How the hire changes: hired by the template only, by the factory only, or by both, apart.',
        }),
        was: Schema.optionalKey(
          Schema.String.annotate({ description: 'The agent the factory hired for the step before; absent where it hired none.' }),
        ),
        now: Schema.optionalKey(
          Schema.String.annotate({ description: 'The agent the template hires for the step; absent where it hires none.' }),
        ),
      }),
    ).annotate({ description: "Each step's hire the takeover changes." }),
    revisions: Schema.Struct({
      was: Schema.Literals(REVISIONS_POLICIES).annotate({ description: 'The revisions policy before the takeover.' }),
      now: Schema.Literals(REVISIONS_POLICIES).annotate({ description: 'The revisions policy after it.' }),
    }).annotate({ description: 'The revisions policy before and after the takeover.' }),
    rules: Schema.NullOr(Schema.String).annotate({
      description: "The file of the store's rules that are no longer read; null where they hold no words.",
    }),
    runs: Schema.Struct({
      ids: Schema.Array(Schema.String).annotate({ description: 'The ids of the runs waiting or in flight.' }),
      policy: Schema.Literals(REVISIONS_POLICIES).annotate({ description: 'The revisions policy they follow after the takeover.' }),
    }).annotate({ description: 'The runs waiting or in flight, and the policy they follow after the takeover.' }),
    stranded: Schema.Struct({
      cards: Schema.Array(
        Schema.Struct({
          name: Schema.String.annotate({ description: "The card's name." }),
          workflow: Schema.NullOr(Schema.String).annotate({ description: 'The workflow the card names; null where it names none.' }),
          started: Schema.Boolean.annotate({ description: 'Whether a run started from the card.' }),
        }),
      ).annotate({ description: 'The cards the takeover would strand.' }),
      schedules: Schema.Array(Schema.String).annotate({ description: 'The schedules the takeover would strand.' }),
    }).annotate({ description: 'The cards and schedules the takeover would strand.' }),
    dropped: Schema.Array(Schema.String).annotate({
      description:
        'The settings the factory holds that the takeover drops: neither the template nor a workflow it will offer declares them.',
    }),
  }).annotate({ description: 'What the takeover changes of the factory.' }),
  installs: Schema.optionalKey(Installs),
  personOnly: Schema.optionalKey(
    Schema.Literal(true).annotate({
      description:
        "True where only a person takes the factory over, since the template brings a role that sets the factory's Secrets; absent otherwise.",
    }),
  ),
  digest: Schema.String.annotate({ description: "The plan's digest." }),
  line: Schema.String.annotate({ description: "The line that adopts the factory, with the plan's digest." }),
});
export type FactoryAdoptPlan = typeof FactoryAdoptPlan.Type;

/**
 * An upgrade filed (`POST /api/factories/<factory>/upgrade`): the version wanted, or, where only its add-ons change, the one it has where
 * none is given; the template where it is read from another, the add-ons to attach and to detach, the
 * settings as `--set` words, the digest of the plan its preview printed (`plan`), and, for a version below the one applied, `downgrade`.
 */
export const FactoryUpgradeWrite = Schema.Struct({
  to: Schema.optionalKey(Schema.String.annotate({ description: 'The version wanted.' })),
  template: Schema.optionalKey(
    TemplateGiven.annotate({ description: 'The template to read it from, where another than the factory names.' }),
  ),
  addOns: Schema.optionalKey(
    Schema.Array(TemplateGiven).annotate({
      description: 'The add-ons to attach, or to move to the version read, each as a template is given.',
    }),
  ),
  detach: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The add-ons to detach, by name.' })),
  sets: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: "The template's settings as `--set` words, `<key>=<value>`." }),
  ),
  renames: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        block: Schema.String.annotate({
          description: 'The workflow block to rename, as the filing gives it: `workflow/<name>@<catalog>`.',
        }),
        name: Schema.String.annotate({ description: 'The name its workflow takes in the factory.' }),
      }),
    ).annotate({ description: 'The names the workflow blocks attached take in the factory; the block keeps its identity.' }),
  ),
  accept: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: "The suggested starts to accept, by the names the plan's `suggests` gives." }),
  ),
  decline: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: 'The suggested starts to decline, or to take back after they were accepted.' }),
  ),
  plan: Schema.optionalKey(Schema.String.annotate({ description: 'The digest of the plan its preview printed.' })),
  downgrade: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether to go to a version below the one applied.' })),
});
export type FactoryUpgradeWrite = typeof FactoryUpgradeWrite.Type;

/**
 * What an upgrade filed: the factory, the version its base holds (absent where no status names it) and the one wanted, its file, the
 * settings it drops, and how many conflicts wait for a choice.
 */
export const FactoryUpgraded = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  from: Schema.optionalKey(Schema.String.annotate({ description: 'The version its base holds; absent where no status names it.' })),
  to: Schema.String.annotate({ description: 'The version wanted.' }),
  file: Schema.String.annotate({ description: "Its record's key." }),
  dropped: Schema.Array(Schema.String).annotate({ description: 'The settings the upgrade drops.' }),
  removed: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: 'The settings the template version declares removed, which the upgrade drops.',
    }),
  ),
  conflicts: describedNumber('How many conflicts wait for a choice.'),
  addOns: AddOnMoves,
  first: FirstAddOns,
  suggests: SuggestedTriggers,
  unwalled: Unwalled,
});
export type FactoryUpgraded = typeof FactoryUpgraded.Type;

/**
 * The person's choice for one conflict of an upgrade (`POST /api/factories/<factory>/resolve`): the conflict, as the preview names it,
 * and one of `ours`, `theirs` and `text`, the words it becomes — the text of a file, never its path.
 */
export const FactoryResolveWrite = Schema.Struct({
  conflict: Schema.String.annotate({ description: 'The conflict, as the preview names it.' }),
  ours: Schema.optionalKey(Schema.Boolean.annotate({ description: "Whether to keep the factory's side." })),
  theirs: Schema.optionalKey(Schema.Boolean.annotate({ description: "Whether to take the template's side." })),
  text: Schema.optionalKey(Schema.String.annotate({ description: 'The words the conflict becomes: the text of a file, never its path.' })),
});
export type FactoryResolveWrite = typeof FactoryResolveWrite.Type;

/**
 * What a choice wrote: the factory, the conflict, the version, the file the choices are kept in, the conflicts still without one, the
 * object proposed as the choices of its conflicts compose it where one was (its kind, name and proposal), and the proposals the merge
 * waits on.
 */
export const FactoryResolved = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  at: Schema.String.annotate({ description: 'The conflict the choice was for.' }),
  to: Schema.String.annotate({ description: 'The version of the upgrade.' }),
  file: Schema.String.annotate({ description: 'The file the choices are kept in.' }),
  left: Schema.Array(Schema.String).annotate({ description: 'The conflicts still without a choice.' }),
  proposed: Schema.optionalKey(
    Schema.Struct({
      kind: Schema.Literals(PROPOSABLE_KINDS).annotate({ description: 'The kind of the object proposed.' }),
      name: Schema.String.annotate({ description: 'The name of the object proposed.' }),
      proposal: Schema.String.annotate({ description: 'The proposal made of it.' }),
    }).annotate({ description: 'The object proposed as the choices of its conflicts compose it; absent where none was.' }),
  ),
  waits: Schema.Array(Schema.String).annotate({ description: 'The proposals the merge waits on.' }),
});
export type FactoryResolved = typeof FactoryResolved.Type;
