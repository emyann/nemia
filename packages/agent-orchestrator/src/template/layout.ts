/**
 * A factory template's folder, as draft 3 lays it out: its documents' types, the canonical layout as rules over its files' paths
 * (`layoutRefusals`), and what each YAML document must hold, key by key (`documentRefusals`). Pure: the store reads the folder and hands
 * in its paths and each document's data; a refusal points into a document by the keys and indexes that lead to it (`Refusal.at`), and the
 * store turns that into a line.
 */
import { HARNESS_KNOBS } from 'agent-runtime/vocabulary';
import { HARNESS_FENCE_KEYS } from '../harness/harness.ts';
import { SKILL_NAME } from '../keys/index.ts';
import { REVISIONS_POLICIES, type RevisionsPolicy } from '../factory/factory.ts';
import type { SettingDeclaration } from '../setting/setting.ts';
import type { InLayout } from '../../contracts/template-layout.contract.ts';
import { ownedInTemplate } from '../factory/home/home.ts';

/** The version of the template layout, the schema every document of a template is written in: no `apiVersion` objects serve. */
export const TEMPLATE_LAYOUT_VERSION = 'nemia.dev/v1alpha1';

/**
 * A problem of a template: the file, the keys and indexes leading to the value in its document (none for the file), the line and column
 * it stands at in a file that is no document, where it has one, and the words.
 */
export type Refusal = { file: string; at: ReadonlyArray<string | number>; line?: number; col?: number; message: string };

/**
 * A template's folder as read: its name, each file by its path from the folder with `/` between parts, and each document that parsed, by
 * its file, as plain data.
 */
export type ReadFolder = { name: string; files: readonly string[]; documents: ReadonlyMap<string, unknown> };

/** Text: the words themselves, or a file of the folder (`{ path }`). A git or url source is not read yet. */
type Text = string | { path: string };

/**
 * A setting a template's own files read (`spec.settings`): its type, what it is for, the value taken when the factory holds none and,
 * for a boolean, the host whose clones set it true when it is a factory's first writable volume (`whenOrigin`, `originParams`), and
 * whether the template asks it of a person applying it (`ask`), never with `whenOrigin`. Its `group` is the declaration's own
 * (`SettingDeclaration`).
 */
export type TemplateSetting = SettingDeclaration & {
  whenOrigin?: string;
  ask?: boolean;
};

/**
 * The manifest's spec: the content's version, the factory's instruction and its rules, its settings, who fills each
 * `<workflow>/<step>`, and whether its runs follow merged revisions (`RevisionsPolicy`, pinned when it says nothing).
 */
export type FactorySpec = {
  version: string;
  instruction?: Text;
  rules?: Text;
  settings?: Readonly<Record<string, TemplateSetting>>;
  hires: Readonly<Record<string, string>>;
  revisions?: RevisionsPolicy;
  /**
   * The card triggers a factory made from the template has, by name: a label selector over a card's labels, often a setting's value,
   * and the workflow of the template a card naming none is queued on. One whose selector renders empty is not made (`renderFactory`).
   */
  triggers?: Readonly<Record<string, TemplateTrigger>>;
  /**
   * The values each label key takes on the cards and runs of a factory made from the template, as `key=value` words apart by whitespace,
   * often a setting's value: a label of such a key written with another value is refused. None where it renders empty.
   */
  labelValues?: string;
  /**
   * The label keys every card of a factory made from the template carries, words apart by whitespace, often a setting's value: a card
   * filed without one is filed all the same and answers a warning. None where it renders empty.
   */
  requiredLabels?: string;
  /** The workflow of the template a first card on a factory made from it runs in. */
  firstWorkflow?: string;
  /**
   * The builtin add-ons that a factory made from the template starts with (`startingAddOnsIn`): each by its name, the values it
   * starts with for the add-on's own settings, and the origin it is attached under where it has one: `whenOrigin` a host the factory's
   * first writable volume was cloned from, `unlessOrigin` a host it was not.
   */
  addOns?: readonly {
    name: string;
    settings?: Readonly<Record<string, string | number | boolean>>;
    whenOrigin?: string;
    unlessOrigin?: string;
  }[];
  /**
   * What an upgrade onto this version from an older major does (`upgradeDeclaredIn`): `addOns`, the builtin add-ons it attaches, each
   * by name and the values the factory held of settings (`whenSetting`) it is picked by; `removedSettings`, the settings this major
   * removes, said removed rather than dropped; `removedOutputs`, the closeout fields it removes, each `<workflow>/<step>.<field>`,
   * which hold the upgrade while the merged tree still names one; and `countsOnWall`, that the version counts on the machine's wall for
   * what its agents' fences no longer refuse, which the upgrade warns of where the machine cannot make one.
   */
  upgrade?: {
    addOns?: readonly { name: string; whenSetting?: Readonly<Record<string, string | number | boolean>> }[];
    removedSettings?: readonly string[];
    removedOutputs?: readonly string[];
    countsOnWall?: boolean;
  };
};

/** A template's card trigger (`FactorySpec.triggers`): its selector, and its target, a workflow of the template. */
type TemplateTrigger = { selector: string; target: { kind: 'Workflow'; name: string } };

/**
 * What each of a package's YAML files is, and the name its document must carry: its folder's, or the package's for the manifest, whose
 * kind says which package it is.
 */
export type DocumentFile = {
  kind: 'FactoryTemplate' | 'AddOn' | 'Agent' | 'Skill' | 'Program' | 'Role' | 'RoleBinding' | 'ClusterRoleBinding' | 'Lock';
  name: string | undefined;
};

/** The document each folder of a template holds: its holder, its file, and the kind it is. */
const DOCUMENT_FILES = [
  ['agents', 'agent.yaml', 'Agent'],
  ['skills', 'skill.yaml', 'Skill'],
  ['programs', 'program.yaml', 'Program'],
  ['roles', 'role.yaml', 'Role'],
  ['rolebindings', 'rolebinding.yaml', 'RoleBinding'],
  ['clusterrolebindings', 'clusterrolebinding.yaml', 'ClusterRoleBinding'],
] as const satisfies ReadonlyArray<readonly [string, string, DocumentFile['kind']]>;

/**
 * The kind of document `file` holds and the name it must carry, or undefined for a file that is not one of the layout's documents.
 * @param file The file's path in the template's folder.
 * @param template The template's name, the name its `nemia.yaml` must carry.
 * @param manifest The kind of the package, which its `nemia.yaml` holds: a template, or an add-on.
 */
export function documentFile(file: string, template: string, manifest: 'FactoryTemplate' | 'AddOn' = 'FactoryTemplate') {
  if (file === 'nemia.yaml') return { kind: manifest, name: template } satisfies DocumentFile | undefined as DocumentFile | undefined;
  if (file === 'nemia.lock.yaml') return { kind: 'Lock', name: undefined } satisfies DocumentFile | undefined as DocumentFile | undefined;
  const [holder, name, leaf, ...more] = file.split('/');
  const kind = DOCUMENT_FILES.find(([folder, document]) => folder === holder && document === leaf)?.[2];
  if (kind === undefined || more.length > 0) return undefined;
  return { kind, name } satisfies DocumentFile | undefined as DocumentFile | undefined;
}

/** The files an agent's folder may hold. */
const AGENT_FILES = ['agent.yaml', 'instructions.md', 'output.schema.json', 'view.json', 'gate-view.json'];

/** The files a template's root may hold. */
const ROOT_FILES = ['nemia.yaml', 'NEMIA.md', 'RULES.md', 'nemia.lock.yaml'];

/** The layout, said once for every refusal of a file outside it. */
const LAYOUT =
  "A template holds nemia.yaml, NEMIA.md, RULES.md and nemia.lock.yaml at its root; workflows/<workflow>/WORKFLOW.md (its description and needs), each step's <step>.md (its keys in the frontmatter) " +
  'and any file that is not .md or .yaml; agents/<agent>/agent.yaml, instructions.md, output.schema.json, view.json and gate-view.json; ' +
  'skills/<skill>/SKILL.md and anything beside it; programs/<program>/program.yaml; roles/<role>/role.yaml, rolebindings/<binding>/rolebinding.yaml and clusterrolebindings/<binding>/clusterrolebinding.yaml, the access its factory is given; carried/ and any file in it, the files its workflows share; home/ its page and its skills alone, the home its sessions start in; and a file a {path:} names';

/**
 * Whether `rest`, a file's path in a workflow's folder after the folder's name, is one the layout gives it: a `.md` directly in it (the
 * page and each step's file), and any file that is no `.md` or `.yaml`, at any depth.
 */
const inWorkflow = (rest: string) => {
  const direct = !rest.includes('/');
  return (direct && rest.endsWith('.md')) || !(rest.endsWith('.md') || rest.endsWith('.yaml'));
};

/**
 * What follows the folder's name in `inHolder`, a file's path under a holder (`workflows/`, `agents/`, `skills/`) after the holder's own
 * `/`: none where the path holds no file of a folder.
 */
const pastFolder = (inHolder: string) => {
  const slash = inHolder.indexOf('/');
  if (slash < 0) return undefined;
  const rest = inHolder.slice(slash).slice(1);
  return rest.length === 0 ? undefined : rest;
};

/**
 * Whether the layout gives `file` a place (the contract `template-layout.contract.ts`); `named` are the files a `{ path }` of a document
 * names. Read by the holder's prefix rather than by splitting the path, which the verifier does not model.
 * @param file The file's path in the template's folder.
 * @param named The files a `{ path }` of a document names.
 * @param owned The files of its `home/` that have an owner (`ownedInTemplate`).
 * @public
 */
export const inLayout: InLayout = (file, named, owned) => {
  if (named.has(file) || ROOT_FILES.includes(file)) return true;
  if (!file.includes('/')) return false;
  if (file.startsWith('carried/')) return file.length > 'carried/'.length && !file.endsWith('/');
  if (file.startsWith('home/')) return owned.has(file);
  if (file.startsWith('workflows/')) {
    const rest = pastFolder(file.slice('workflows/'.length));
    return rest !== undefined && inWorkflow(rest);
  }
  if (file.startsWith('agents/')) {
    const rest = pastFolder(file.slice('agents/'.length));
    return rest !== undefined && !rest.includes('/') && AGENT_FILES.includes(rest);
  }
  if (file.startsWith('skills/')) return pastFolder(file.slice('skills/'.length)) !== undefined;
  if (file.startsWith('programs/')) return pastFolder(file.slice('programs/'.length)) === 'program.yaml';
  if (file.startsWith('roles/')) return pastFolder(file.slice('roles/'.length)) === 'role.yaml';
  if (file.startsWith('rolebindings/')) return pastFolder(file.slice('rolebindings/'.length)) === 'rolebinding.yaml';
  if (file.startsWith('clusterrolebindings/')) return pastFolder(file.slice('clusterrolebindings/'.length)) === 'clusterrolebinding.yaml';
  return false;
};

/** The file each folder of a kind must hold, and what the folder is. */
const HOLDS = {
  workflows: ['WORKFLOW.md', 'a workflow'],
  agents: ['agent.yaml', 'an agent'],
  skills: ['SKILL.md', 'a skill'],
  programs: ['program.yaml', 'a program'],
  roles: ['role.yaml', 'a role'],
  rolebindings: ['rolebinding.yaml', 'a role binding'],
  clusterrolebindings: ['clusterrolebinding.yaml', 'a cluster role binding'],
} as const;

/**
 * What the folders of `files` lack or are misnamed: a folder of workflows/, agents/ or skills/ without its file, or not named a Name.
 * @param files The files of the package's folder, each by its path from it.
 */
export function folderRefusals(files: readonly string[]) {
  const folders = new Set(
    files.flatMap((file) => {
      const [holder, name, ...rest] = file.split('/');
      return holder !== undefined && holder in HOLDS && name !== undefined && rest.length > 0 ? [`${holder}/${name}`] : [];
    }),
  );
  return [...folders].flatMap((folder) => {
    const [holder, name] = folder.split('/') as [keyof typeof HOLDS, string];
    const [file, what] = HOLDS[holder];
    const refusals: Refusal[] = [];
    if (!SKILL_NAME.test(name))
      refusals.push({ file: folder, at: [], message: `${folder} is not a name: ${what}'s folder is lowercase words joined by dashes.` });
    if (!files.includes(`${folder}/${file}`))
      refusals.push({
        file: folder,
        at: [],
        message: `${folder} holds no ${file}, and ${what} is its ${file}: write it, or remove the folder.`,
      });
    return refusals;
  });
}

/** Why `file` is outside the layout, and the fix: for a `workflow.yaml` of the former layout, where each of its keys goes. */
const outsideWords = (file: string) =>
  /^workflows\/[^/]+\/workflow\.yaml$/.test(file)
    ? `${file} is the former layout of a workflow, which a template no longer reads. Move each step of it into its own file, workflows/<workflow>/<step>.md, its keys in the frontmatter as they are written there (an \`overrides:\` block's keys flat: \`skills:\`, \`mcp:\`, \`harness:\`, \`model:\`, and its fence under \`<harness>: { fence: … }\`) and its instruction as the body; move its description and its needs into the frontmatter of WORKFLOW.md; then delete it.`
    : `${file} is outside the template's layout. ${LAYOUT}. Move it there, or remove it.`;

/**
 * What the layout refuses of `folder`'s files: one outside it, a folder of workflows/, agents/ or skills/ without its file or not a name,
 * and a template with no nemia.yaml. `named` are the files a `{ path }` names, each in the layout. A file of its `home/` nobody owns is
 * `homeRefusals`': a factory that holds one already goes on rendering a template that holds it.
 * @param folder The template's folder, read down to its files.
 * @param named The files a `{ path }` of a document names.
 */
export function layoutRefusals(folder: Pick<ReadFolder, 'files'>, named: ReadonlySet<string>) {
  const outside = folder.files
    .filter((file) => !file.startsWith('home/') && !inLayout(file, named, NONE))
    .map((file) => ({ file, at: [], message: outsideWords(file) }));
  const manifest = folder.files.includes('nemia.yaml')
    ? []
    : [{ file: 'nemia.yaml', at: [], message: 'the template has no nemia.yaml, its manifest: write one, of kind FactoryTemplate.' }];
  return [...manifest, ...outside, ...folderRefusals(folder.files)];
}

/** No file. */
const NONE: ReadonlySet<string> = new Set();

/**
 * What the layout refuses of a template's `home/`: each file nobody owns, unless a `{ path }` names it. Asked where a template is
 * written — linted, packed — and not where a factory renders it.
 * @param files Every file of the template, by its path from its root.
 * @param named The files a `{ path }` of a document names.
 */
export function homeRefusals(files: readonly string[], named: ReadonlySet<string>) {
  const owned = ownedInTemplate(files);
  return files
    .filter((file) => file.startsWith('home/') && !inLayout(file, named, owned))
    .map((file) => ({ file, at: [], message: outsideWords(file) })) satisfies Refusal[];
}

/**
 * A value's leaf kinds: what it must be, a string for a `flag` (a boolean a setting writes), and `not-yet` for a git or url source.
 */
type Leaf =
  | 'string'
  | 'number'
  | 'boolean'
  | 'flag'
  | 'strings'
  | 'lines'
  | 'text'
  | 'words'
  | 'option'
  | 'revisions'
  | 'value'
  | 'any'
  | 'not-yet';

/**
 * A document's shape: a leaf, a list of one shape, or named fields, some required, the shape of any other key (`rest`), and each key
 * that was renamed, by its former name (`renamed`), whose refusal names the key to write, or taken out (`removed`), whose refusal says to
 * remove it and where what it was for is said now.
 */
type Shape =
  | Leaf
  | { readonly list: Shape }
  | {
      readonly fields: Readonly<Record<string, Shape>>;
      readonly required?: readonly string[];
      readonly rest?: Shape;
      readonly renamed?: Readonly<Record<string, string>>;
      readonly removed?: Readonly<Record<string, string>>;
    };

/** The fence keys of every harness, the package's one list of them (`harness/harness.ts`), read by the template's shape. */
export { HARNESS_FENCE_KEYS } from '../harness/harness.ts';

/** The keys a harness's block holds. */
export const PROFILE_KEYS = ['model', 'effort', 'context', 'codeMode', 'tracing', 'fence', 'options', 'env'] as const;

const PROFILE: Shape = {
  fields: {
    model: 'words',
    effort: 'words',
    context: 'words',
    codeMode: 'flag',
    tracing: 'flag',
    fence: { fields: Object.fromEntries(HARNESS_FENCE_KEYS.map((key) => [key, isList(key) ? 'lines' : 'string'])) },
    options: { fields: {}, rest: 'option' },
    env: { fields: {}, rest: 'string' },
  },
};

/** Whether the fence key `key` is a tool list of the harness that takes it. */
function isList(key: string) {
  return Object.values(HARNESS_KNOBS).some((knobs) => knobs.fence.lists.includes(key));
}

/** One block per harness, named as the harness. */
const BLOCKS: Readonly<Record<string, Shape>> = Object.fromEntries(Object.keys(HARNESS_KNOBS).map((harness) => [harness, PROFILE]));

const METADATA: Shape = {
  fields: { name: 'string', description: 'string', labels: { fields: {}, rest: 'string' }, annotations: { fields: {}, rest: 'string' } },
  required: ['name'],
};

/**
 * The keys a template's step file holds, in the frontmatter of its `<step>.md`, as a factory's step file writes them: its wiring, its
 * place in the store, its checks, its routes, its own closeout schema (`output:`) and views (`view:`, `gateView:`), the harness it runs
 * on and its block's keys. Not `agent` (a hire fills a step, in `nemia.yaml`), nor `resume`, `writable`, `slot`, `denials` and
 * `remote`, which a template has no place for.
 */
export const TEMPLATE_STEP_KEYS: readonly string[] = [
  'kind',
  'after',
  'triggerRule',
  'consumes',
  'produces',
  'place',
  'gate',
  'budget',
  'check',
  'checks',
  'run',
  'checkMemory',
  'memoryRequest',
  'env',
  'loop',
  'rounds',
  'routes',
  'route',
  'workflow',
  'brief',
  'forEach',
  'card',
  'relabel',
  'waitsFor',
  'retries',
  'checkFailurePolicy',
  'deadlineSeconds',
  'memory',
  'reads',
  'output',
  'view',
  'gateView',
  'tally',
  'harness',
  'skills',
  'mcp',
  ...PROFILE_KEYS.filter((key) => key !== 'fence' && key !== 'options' && key !== 'env'),
  ...HARNESS_FENCE_KEYS,
];

/** The settings a manifest declares, each by its name. */
const SETTINGS: Shape = {
  fields: {},
  rest: {
    fields: {
      type: 'string',
      description: 'string',
      default: 'any',
      oneOf: { list: { fields: { const: 'string', description: 'string' }, required: ['const', 'description'] } },
      whenOrigin: 'string',
      ask: 'boolean',
      group: 'string',
    },
    required: ['type', 'description'],
  },
};

/** Each kind's spec. */
const SPECS: Readonly<Record<Exclude<DocumentFile['kind'], 'Lock'>, Shape>> = {
  FactoryTemplate: {
    fields: {
      version: 'string',
      instruction: 'text',
      rules: 'text',
      settings: SETTINGS,
      hires: { fields: {}, rest: 'string' },
      revisions: 'revisions',
      triggers: {
        fields: {},
        rest: {
          fields: { selector: 'string', target: { fields: { kind: 'string', name: 'string' }, required: ['kind', 'name'] } },
          required: ['selector', 'target'],
        },
      },
      labelValues: 'string',
      requiredLabels: 'string',
      firstWorkflow: 'string',
      addOns: {
        list: {
          fields: { name: 'string', settings: { fields: {}, rest: 'value' }, whenOrigin: 'string', unlessOrigin: 'string' },
          required: ['name'],
        },
      },
      upgrade: {
        fields: {
          addOns: { list: { fields: { name: 'string', whenSetting: { fields: {}, rest: 'value' } }, required: ['name'] } },
          removedSettings: 'strings',
          removedOutputs: 'strings',
          countsOnWall: 'boolean',
        },
      },
      imports: { list: 'not-yet' },
    },
    required: ['version', 'hires'],
    renamed: { parameters: 'settings' },
    removed: { radius: "what a reviewer weighs in a change is said in the reviewer's instructions" },
  },
  AddOn: {
    fields: {
      version: 'string',
      icon: { fields: { path: 'string' }, required: ['path'] },
      needs: {
        fields: {
          nemia: 'string',
          template: { fields: { name: 'string', version: 'string' }, required: ['name'] },
          workflow: { fields: { name: 'string', source: 'string' }, required: ['name', 'source'] },
        },
      },
      settings: SETTINGS,
      blocks: { fields: { workflows: 'strings', agents: 'strings', skills: 'strings' } },
      hires: { fields: {}, rest: 'string' },
      insert: {
        list: {
          fields: { workflow: 'strings', node: 'string', after: 'string', before: 'string' },
          required: ['workflow', 'node'],
        },
      },
      extend: {
        fields: {},
        rest: {
          fields: {
            output: { fields: { path: 'string' }, required: ['path'] },
            instructions: 'text',
            checks: { list: { fields: { name: 'string', run: 'string' }, required: ['name'], rest: 'any' } },
            skills: 'strings',
            mcp: 'strings',
            consumes: 'strings',
            deny: 'strings',
          },
        },
      },
      upgrade: {
        fields: {
          renames: {
            list: {
              fields: {
                version: 'string',
                addOn: 'string',
                programs: { fields: {}, rest: 'string' },
                settings: {
                  list: {
                    fields: { from: 'string', to: 'string', whenValue: 'any', valueOf: 'string' as const, says: 'string' },
                    required: ['from', 'to'],
                  },
                },
              },
              required: ['version'],
            },
          },
        },
      },
    },
    required: ['version'],
  },
  Agent: {
    fields: {
      role: 'string',
      description: 'string',
      instructions: 'text',
      skills: 'strings',
      mcp: 'strings',
      overridable: 'strings',
      output: { fields: { path: 'string' }, required: ['path'] },
      view: { fields: { path: 'string' }, required: ['path'] },
      gateView: { fields: { path: 'string' }, required: ['path'] },
      harness: 'string',
      ...BLOCKS,
    },
    required: ['role', 'description'],
  },
  Skill: { fields: { fetch: { fields: {}, rest: 'not-yet' } } },
  Program: {
    fields: {
      run: 'words',
      shared: 'boolean',
      writes: 'strings',
      env: { fields: {}, rest: 'any' },
      states: { fields: {}, rest: 'strings' },
      listens: {
        list: {
          fields: { event: 'words', workflow: 'words', step: 'words', labels: { fields: {}, rest: 'string' } },
          required: ['event'],
        },
      },
      duties: { list: { fields: { condition: 'words', phase: 'words', optional: 'boolean' }, required: ['condition', 'phase'] } },
      settings: 'strings',
    },
    required: ['run'],
  },
  Role: 'any',
  RoleBinding: 'any',
  ClusterRoleBinding: 'any',
};

/** The shape of a whole document of `kind`. */
const documentShape = (kind: DocumentFile['kind']) =>
  (kind === 'Lock'
    ? { fields: { apiVersion: 'string', kind: 'string', resolved: { list: 'not-yet' } }, required: ['apiVersion', 'kind'] }
    : {
        fields: { apiVersion: 'string', kind: 'string', metadata: METADATA, spec: SPECS[kind] },
        required: ['apiVersion', 'kind', 'metadata', 'spec'],
      }) satisfies Shape as Shape;

/**
 * Whether `value` is a map, as YAML's data model has one: an object that is no list.
 * @param value The value asked of.
 */
export const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A key path as a person reads it: `spec.steps[1].budget`.
 * @param at The key path, each part a key or a list's index.
 */
export const spelled = (at: ReadonlyArray<string | number>) =>
  at.map((part, i) => (typeof part === 'number' ? `[${part}]` : i === 0 ? part : `.${part}`)).join('') || 'the document';

/** Why a source at `at` is not read: v1 carries every file in the folder. */
const notYet = (at: ReadonlyArray<string | number>) =>
  `${spelled(at)} is a git or url source, and a template reads none yet: not yet. Carry the file in the template's folder, and name it {path: <file>}.`;

/** What a text is: words, `{ path: <file> }` or a git or url source is not yet. */
function textRefusal(value: unknown, at: ReadonlyArray<string | number>) {
  if (typeof value === 'string') return undefined;
  if (isMap(value) && ('git' in value || 'url' in value)) return notYet(at);
  if (isMap(value) && Object.keys(value).length === 1 && typeof value.path === 'string') return undefined;
  return `${spelled(at)} is text: the words themselves or {path: <file>}.`;
}

/** Whether `value` is a list of strings. */
const isStrings = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * Whether `value` is a `{ path }` and nothing more: a file of the template named in a list.
 * @param value The value asked of.
 */
export const isPathItem = (value: unknown): value is { path: string } =>
  isMap(value) && Object.keys(value).length === 1 && typeof value.path === 'string';

/** Whether `value` is a harness's tool list: lines, each a string or a `{ path }` naming a file of the template that holds more. */
const isLines = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string' || isPathItem(item));

/** What each plain leaf must be, and how it is said. */
const LEAVES: Readonly<Record<Exclude<Leaf, 'text' | 'not-yet'>, [(value: unknown) => boolean, string]>> = {
  string: [(v) => typeof v === 'string', 'a string'],
  number: [(v) => typeof v === 'number', 'a number'],
  boolean: [(v) => typeof v === 'boolean', 'true or false'],
  flag: [(v) => typeof v === 'boolean' || typeof v === 'string', 'true or false, or a string a setting writes as one'],
  strings: [isStrings, 'a list of strings'],
  lines: [isLines, 'a list of strings and {path: <file>} items, each file a YAML list of strings'],
  words: [(v) => typeof v === 'string', 'a string'],
  option: [(v) => ['string', 'number'].includes(typeof v) || v === true || isStrings(v), 'a string, a number, true or a list of strings'],
  value: [(v) => ['string', 'number', 'boolean'].includes(typeof v), 'a string, a number or true or false'],
  revisions: [(v) => REVISIONS_POLICIES.some((p) => p === v), REVISIONS_POLICIES.join(' or ')],
  any: [() => true, 'anything'],
};

/** Why the leaf at `at` is not what `leaf` says, or undefined. */
function leafRefusal(leaf: Leaf, value: unknown, at: ReadonlyArray<string | number>) {
  if (leaf === 'not-yet') return notYet(at);
  if (leaf === 'text') return textRefusal(value, at);
  const [holds, what] = LEAVES[leaf];
  return holds(value) ? undefined : `${spelled(at)} is ${what}, and here it is ${JSON.stringify(value)}.`;
}

/** What a map at `at` breaks of its `fields` shape: a required key missing, a key it has no place for, and each value's own breaks. */
function fieldsRefusals(file: string, shape: Extract<Shape, { fields: unknown }>, value: unknown, at: ReadonlyArray<string | number>) {
  if (!isMap(value)) return [{ file, at, message: `${spelled(at)} is a map of keys, and here it is ${JSON.stringify(value)}.` }];
  const known = Object.keys(shape.fields);
  const missing = (shape.required ?? [])
    .filter((key) => !(key in value))
    .map((key) => ({ file, at, message: `${spelled(at)} has no \`${key}\`, which it requires: write it.` }));
  const each = Object.entries(value).flatMap(([key, held]) => {
    const inner = shape.fields[key] ?? shape.rest;
    if (inner !== undefined) return shapeRefusals(file, inner, held, [...at, key]);
    const now = Object.hasOwn(shape.renamed ?? {}, key) ? shape.renamed?.[key] : undefined;
    const gone = Object.hasOwn(shape.removed ?? {}, key) ? shape.removed?.[key] : undefined;
    const message =
      now !== undefined
        ? `${spelled([...at, key])} is the former name of ${spelled([...at, now])}: write ${now}: in its place.`
        : gone !== undefined
          ? `${spelled([...at, key])} was removed from Nemia: remove the ${key}: block; ${gone}.`
          : `${spelled([...at, key])} is no key of ${spelled(at)}, which holds ${known.join(', ')}: rename it, or remove it.`;
    return [{ file, at: [...at, key], message }];
  });
  return [...missing, ...each];
}

/** What `value`, at `at` in `file`, breaks of `shape`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function shapeRefusals(file: string, shape: Shape, value: unknown, at: ReadonlyArray<string | number>): Refusal[] {
  if (typeof shape === 'string') {
    const message = leafRefusal(shape, value, at);
    return message === undefined ? [] : [{ file, at, message }];
  }
  if ('fields' in shape) return fieldsRefusals(file, shape, value, at);
  if (!Array.isArray(value)) return [{ file, at, message: `${spelled(at)} is a list, and here it is ${JSON.stringify(value)}.` }];
  return value.flatMap((item, i) => shapeRefusals(file, shape.list, item, [...at, i]));
}

/** What the envelope of `doc`, a document of `kind` in `file`, breaks: its apiVersion, its kind, and its name, its folder's. */
function envelopeRefusals(file: string, expected: DocumentFile, doc: Record<string, unknown>) {
  const refusals: Refusal[] = [];
  if (doc.apiVersion !== TEMPLATE_LAYOUT_VERSION)
    refusals.push({
      file,
      at: ['apiVersion'],
      message: `apiVersion is ${JSON.stringify(doc.apiVersion)}: write ${TEMPLATE_LAYOUT_VERSION}.`,
    });
  if (doc.kind !== expected.kind)
    refusals.push({
      file,
      at: ['kind'],
      message: `kind is ${JSON.stringify(doc.kind)}, and ${file} holds a ${expected.kind}: write kind: ${expected.kind}.`,
    });
  const name = isMap(doc.metadata) ? doc.metadata.name : undefined;
  if (expected.name === undefined || typeof name !== 'string') return refusals satisfies Refusal[];
  if (!SKILL_NAME.test(name))
    refusals.push({ file, at: ['metadata', 'name'], message: `metadata.name ${name} is not a name: lowercase words joined by dashes.` });
  else if (name !== expected.name)
    refusals.push({
      file,
      at: ['metadata', 'name'],
      message: `metadata.name is ${name}, and a document's name is its folder's: write ${expected.name}, or rename the folder.`,
    });
  return refusals satisfies Refusal[];
}

/**
 * What the document `doc` of `file` breaks, in a template named `template`: a wrong apiVersion or kind, a name not its folder's or not a
 * name, a key the kind has no place for at any level, a value of the wrong type, and a git or url source, refused as not yet.
 * @param file The document's path in the template's folder.
 * @param doc The document as YAML parsed it.
 * @param template The template's name.
 * @param manifest The kind of the package, which its `nemia.yaml` holds: a template, or an add-on.
 */
export function documentRefusals(file: string, doc: unknown, template: string, manifest: 'FactoryTemplate' | 'AddOn' = 'FactoryTemplate') {
  const expected = documentFile(file, template, manifest);
  if (expected === undefined) return [];
  if (!isMap(doc)) return [{ file, at: [], message: `${file} is not a map of keys: write the document, ${expected.kind}.` }];
  return [...envelopeRefusals(file, expected, doc), ...shapeRefusals(file, documentShape(expected.kind), doc, [])];
}

/**
 * The strings of a list, by index; none where it is no list.
 * @param value The list, as a document says it.
 */
export const stringsOf = (value: unknown) =>
  (Array.isArray(value)
    ? value.flatMap((item, i) => (typeof item === 'string' ? [[item, i]] : []) satisfies Array<[string, number]>)
    : []) satisfies Array<[string, number]>;
