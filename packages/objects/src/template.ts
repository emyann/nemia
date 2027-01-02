/**
 * The Template: a factory template Nemia builds in, or one a catalog lists, served as an object no namespace holds (cluster-scoped), by
 * its name, a catalog's `<name>@<catalog>`. Its `spec` is its manifest's spec as written (`nemia.yaml`): the content's version, the
 * factory's instruction and rules, the settings a person fills when applying it, who fills each `<workflow>/<step>`, and whether its runs
 * follow merged revisions. Its `status` is what Nemia read of it: where it is read from, its content's digest, the names of its
 * workflows, agents and skills — each served as a sub-resource, in the Schemas a namespace serves them in — what stops it being read,
 * where something does, and for a catalog's the commit it is pinned to and its catalog's trust label.
 *
 * Applying it stays a Factory's action. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema, Struct } from 'effect';
import { API_VERSION, ObjectMeta, describedNumber, listOf } from './meta.ts';
import { CATALOG_TRUSTS } from './words-catalog.ts';
import { REVISIONS_POLICIES, SETTING_TYPES } from './words.ts';
import { SettingChoice } from './workflow-output.ts';

/** Text as a template writes it: the words themselves, or a file of the template (`{ path }`). */
export const TemplateText = Schema.Union([
  Schema.String,
  Schema.Struct({ path: Schema.String.annotate({ description: 'A file of the template whose text it is.' }) }),
]);
export type TemplateText = typeof TemplateText.Type;

/** A value a person gives when the template is applied: its type, what it is for, and the value taken when they give none. */
export const TemplateSetting = Schema.Struct({
  type: Schema.Literals(SETTING_TYPES).annotate({ description: "The setting's type." }),
  description: Schema.String.annotate({ description: 'What the setting is for.' }),
  default: Schema.optionalKey(
    Schema.Union([Schema.String, Schema.Number, Schema.Boolean]).annotate({ description: 'The value taken when the person gives none.' }),
  ),
  oneOf: Schema.optionalKey(
    Schema.Array(SettingChoice).annotate({
      description: 'The values the setting takes, each with what it means, in the order they are offered; absent where it takes any.',
    }),
  ),
  whenOrigin: Schema.optionalKey(
    Schema.String.annotate({
      description: "The host whose clones set this boolean true when it is a factory's first writable volume, and any other volume false.",
    }),
  ),
  ask: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether the template asks this setting of a person applying it, drawn open rather than folded; never with whenOrigin.',
    }),
  ),
  group: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The heading the template reads this setting under. Groups are listed in the order the template first names one, in the order of the settings, with the settings of no group after them; absent where the template names none, which reads as a flat list.',
    }),
  ),
});
export type TemplateSetting = typeof TemplateSetting.Type;

/** An add-on a template lists as its factory's start (`spec.addOns`). */
export const TemplateAddOn = Schema.Struct({
  name: Schema.String.annotate({ description: 'The name of the add-on Nemia ships that the factory starts with.' }),
  settings: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Number, Schema.Boolean])).annotate({
      description: "The values the factory starts with for the add-on's own settings, by name.",
    }),
  ),
  whenOrigin: Schema.optionalKey(
    Schema.String.annotate({
      description: "A host: the add-on is attached only where the factory's first writable volume was cloned from it.",
    }),
  ),
  unlessOrigin: Schema.optionalKey(
    Schema.String.annotate({
      description: "A host: the add-on is attached everywhere but where the factory's first writable volume was cloned from it.",
    }),
  ),
}).annotate({
  description: 'An add-on a factory made from the template starts with, and the origin it is attached under, where it has one.',
});
export type TemplateAddOn = typeof TemplateAddOn.Type;

/** An add-on a template version attaches on an upgrade from an older major (`spec.upgrade.addOns`). */
export const TemplateUpgradeAddOn = Schema.Struct({
  name: Schema.String.annotate({ description: 'The name of the add-on Nemia ships that the upgrade attaches.' }),
  whenSetting: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Number, Schema.Boolean])).annotate({
      description:
        'The values the factory held of these settings before the upgrade: the add-on is attached only where it held each; absent attaches it always.',
    }),
  ),
}).annotate({ description: 'An add-on an upgrade attaches, and the settings the factory held that it is picked by, where it has any.' });
export type TemplateUpgradeAddOn = typeof TemplateUpgradeAddOn.Type;

/** What an upgrade onto a template version from an older major does (`spec.upgrade`). */
export const TemplateUpgrade = Schema.Struct({
  addOns: Schema.optionalKey(
    Schema.Array(TemplateUpgradeAddOn).annotate({
      description: 'The add-ons the upgrade attaches, each picked by the settings the factory held.',
    }),
  ),
  removedSettings: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: 'The settings the version removes: an upgrade says them removed, not dropped.' }),
  ),
  removedOutputs: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        "The closeout fields the version removes, each written <workflow>/<step>.<field>: an upgrade is held while a file of that workflow in the factory's tree still names one its step no longer declares.",
    }),
  ),
  countsOnWall: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "Whether the version counts on the machine's wall for what its agents' fences no longer refuse: an upgrade onto it warns where the machine cannot make one.",
    }),
  ),
}).annotate({
  description: 'What an upgrade onto the version from an older major attaches and removes, and whether it counts on the wall.',
});
export type TemplateUpgrade = typeof TemplateUpgrade.Type;

/** The manifest's spec, as written; a key it does not give is absent. */
export const TemplateSpec = Schema.Struct({
  version: Schema.optionalKey(Schema.String.annotate({ description: "The content's version." })),
  description: Schema.optionalKey(Schema.String.annotate({ description: 'What the template is.' })),
  instruction: Schema.optionalKey(TemplateText.annotate({ description: "The factory's instruction." })),
  rules: Schema.optionalKey(TemplateText.annotate({ description: "The factory's rules." })),
  settings: Schema.Record(Schema.String, TemplateSetting).annotate({
    description:
      "The values a person fills when applying the template, by setting name, in the order the template declares them: its manifest's settings first, then each workflow page's, by the page's path.",
  }),
  hires: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'The agent that fills each <workflow>/<step>, by that name.',
  }),
  revisions: Schema.optionalKey(
    Schema.Literals(REVISIONS_POLICIES).annotate({ description: "Whether the factory's runs follow merged revisions." }),
  ),
  addOns: Schema.optionalKey(
    Schema.Array(TemplateAddOn).annotate({
      description: 'The add-ons Nemia ships that a factory made from the template starts with, in order.',
    }),
  ),
  upgrade: Schema.optionalKey(TemplateUpgrade),
}).annotate({
  description:
    "The template's manifest as written: its version, description, instruction, rules, settings, hires, revisions policy and the add-ons a factory starts with.",
});
export type TemplateSpec = typeof TemplateSpec.Type;

/** A card trigger a template gives: its name, the labels it matches and the workflow a matching card is sent to. */
export const TemplateTrigger = Schema.Struct({
  name: Schema.String.annotate({ description: "The trigger's name." }),
  labelSelector: Schema.String.annotate({ description: 'The labels a card must match, as the manifest writes them.' }),
  workflow: Schema.String.annotate({ description: 'The workflow of the template a matching card is sent to.' }),
}).annotate({ description: 'A card trigger of a template: the labels it matches and the workflow it sends a matching card to.' });
export type TemplateTrigger = typeof TemplateTrigger.Type;

/** Where a package taken from a catalog is read: its repository, its folder there and the commit it is pinned to. */
export const PackageFrom = Schema.Struct({
  repository: Schema.String.annotate({ description: 'The repository the package is taken from.' }),
  path: Schema.String.annotate({ description: "The package's folder in the repository." }),
  commit: Schema.String.annotate({ description: 'The commit it is pinned to.' }),
}).annotate({
  description:
    'Where a package taken from a catalog is read: its repository, its folder and the commit; absent for one of Nemia or a folder.',
});

/** The catalog a template is listed by: its name, and the trust label the person gave it. */
const TemplateCatalog = Schema.Struct({
  name: Schema.String.annotate({ description: "The catalog's name." }),
  trust: Schema.Literals(CATALOG_TRUSTS).annotate({ description: 'The trust label the person gave the catalog.' }),
}).annotate({ description: 'The catalog that lists the template, with its trust label; absent for a template Nemia ships.' });

/**
 * What Nemia read of it: where it is read from (`source`), for a catalog's its pin (`from`) and its catalog, its content's digest (absent
 * where its tree does not read), the names of its workflows, agents, skills and programs, its triggers, its access files and its MCP
 * servers, sorted, and each problem that stops it being read or applied, as a person reads one.
 */
export const TemplateStatus = Schema.Struct({
  source: Schema.String.annotate({ description: 'Where the template is read from.' }),
  from: Schema.optionalKey(PackageFrom),
  catalog: Schema.optionalKey(TemplateCatalog),
  digest: Schema.optionalKey(Schema.String.annotate({ description: "Its content's digest; absent where its tree does not read." })),
  workflows: Schema.Array(Schema.String).annotate({ description: 'The names of its workflows, sorted.' }),
  agents: Schema.Array(Schema.String).annotate({ description: 'The names of its agents, sorted.' }),
  skills: Schema.Array(Schema.String).annotate({ description: 'The names of its skills, sorted.' }),
  programs: Schema.Array(Schema.String).annotate({ description: 'The names of its programs, sorted.' }),
  triggers: Schema.Array(TemplateTrigger).annotate({
    description: 'The card triggers it gives a factory made from it, by name, as its manifest writes them.',
  }),
  access: Schema.Array(Schema.String).annotate({
    description: 'The paths of its access files (roles, role bindings and cluster role bindings), sorted.',
  }),
  mcpServers: Schema.Array(Schema.String).annotate({ description: 'The names of the MCP servers its agents use, sorted.' }),
  problems: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: 'Each problem that stops it being read or applied, as a person reads one.' }),
  ),
}).annotate({
  description:
    'What Nemia read of the template: where it is read from, its digest, its workflows, agents and skills, and each problem that stops it being read or applied.',
});
export type TemplateStatus = typeof TemplateStatus.Type;

/** One file of a template: its path, its mode and its bytes in base64. */
export const TemplateFile = Schema.Struct({
  path: Schema.String.annotate({ description: "The file's path in the template, with /." }),
  mode: describedNumber("The file's permission bits."),
  content: Schema.String.annotate({ description: "The file's bytes, base64." }),
}).annotate({ description: 'One file of a template, its bytes in base64.' });
export type TemplateFile = typeof TemplateFile.Type;

/** The files of the template a factory applied, at the version it applied, and its rules text where it gives rules. */
export const TemplateFiles = Schema.Struct({
  name: Schema.String.annotate({ description: "The template's name." }),
  version: Schema.String.annotate({ description: 'The version the factory applied.' }),
  files: Schema.Array(TemplateFile).annotate({ description: 'Every file of the template at that version, by path.' }),
  rules: Schema.optionalKey(
    Schema.String.annotate({ description: "The text of the factory's rules the template gives; absent where it gives none." }),
  ),
}).annotate({ description: 'The files of the template a factory applied, at the version it applied, and the text of its rules.' });
export type TemplateFiles = typeof TemplateFiles.Type;

/** A template, as an object. */
export const Template = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Template').annotate({
    description: 'What the object is: a Template, a factory template Nemia builds in or a catalog lists, applied to make a factory.',
  }),
  metadata: ObjectMeta,
  spec: TemplateSpec,
  status: TemplateStatus,
});
export type Template = typeof Template.Type;

/** A template as a list serves it: its object without its instruction or its rules, which a read of the template answers. */
const TemplateListed = Schema.Struct({
  ...Template.fields,
  spec: TemplateSpec.mapFields(Struct.omit(['instruction', 'rules'])).annotate({
    description:
      "The template's manifest without its instruction or rules, which a read of the template answers: its version, description, settings, hires, revisions policy and starting add-ons.",
  }),
}).annotate({ description: "A template as a list serves it, without its files' content (LISTED_WITHOUT)." });
type TemplateListed = typeof TemplateListed.Type;

/** A page of the templates, each without its files' content. */
export const TemplateList = listOf('Template', TemplateListed);
export type TemplateList = typeof TemplateList.Type;
