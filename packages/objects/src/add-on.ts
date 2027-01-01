/**
 * The AddOn: a package Nemia ships that extends a factory, served as an object no namespace holds (cluster-scoped), by its name. Its
 * `spec` is its manifest's spec as written (`nemia.yaml` of kind `AddOn`): its version, what it needs, the blocks it lists, the settings
 * it declares, the agents it hires, the steps it inserts and what it adds to steps a template has. Its `status` is what Nemia read of it:
 * where it is read from, its content's digest, its picture where one is taken, the names of the workflows, agents, skills and programs it
 * brings, and what stops it being read, where something does.
 *
 * Attaching it stays a Factory's action (`nemia factory upgrade --add-on`). Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { TemplateSetting, TemplateText } from './template.ts';

/** The versions an add-on works with: Nemia's, and a template's name and versions. */
export const AddOnNeeds = Schema.Struct({
  nemia: Schema.optionalKey(Schema.String.annotate({ description: "The versions of Nemia it works with, as a range: '>=1.88'." })),
  template: Schema.optionalKey(
    Schema.Struct({
      name: Schema.String.annotate({ description: 'The template it goes into.' }),
      version: Schema.optionalKey(Schema.String.annotate({ description: "The template's versions it works with, as a range." })),
    }).annotate({ description: 'The template it goes into; absent for an add-on that goes into any factory.' }),
  ),
}).annotate({ description: 'The versions it works with; a key left out holds no bound.' });
export type AddOnNeeds = typeof AddOnNeeds.Type;

/** The blocks an add-on lists by name, kept once beside the folder of add-ons it is in. */
export const AddOnBlocks = Schema.Struct({
  workflows: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The workflows it lists.' })),
  agents: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The agents it lists.' })),
  skills: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The skills it lists.' })),
}).annotate({ description: 'The blocks it shares with other add-ons, by kind and name.' });
export type AddOnBlocks = typeof AddOnBlocks.Type;

/** A step an add-on inserts: its name, the workflows it goes into, and the step it goes after or before. */
export const AddOnInsert = Schema.Struct({
  workflow: Schema.Array(Schema.String).annotate({ description: 'The workflows the step goes into.' }),
  node: Schema.String.annotate({ description: "The step's name." }),
  after: Schema.optionalKey(Schema.String.annotate({ description: 'The step it goes after, taking over its followers.' })),
  before: Schema.optionalKey(Schema.String.annotate({ description: 'The step it goes in front of, alone.' })),
}).annotate({ description: 'A step it inserts, and where.' });
export type AddOnInsert = typeof AddOnInsert.Type;

/** What an add-on adds to a step a template has; it changes and removes nothing. */
export const AddOnExtend = Schema.Struct({
  output: Schema.optionalKey(
    Schema.Struct({ path: Schema.String.annotate({ description: 'A file of the add-on: a closeout schema.' }) }).annotate({
      description: 'The closeout fields it adds, as a schema file of the add-on.',
    }),
  ),
  instructions: Schema.optionalKey(TemplateText.annotate({ description: "A section added at the end of the step's instructions." })),
  checks: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        name: Schema.String.annotate({ description: "The check's name." }),
        run: Schema.optionalKey(Schema.String.annotate({ description: 'The command it runs.' })),
      }),
    ).annotate({ description: 'The named checks it adds.' }),
  ),
  skills: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The skills it adds.' })),
  mcp: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The MCP servers it adds.' })),
  consumes: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'What the step now reads from an earlier one.' })),
  deny: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: 'The tools the step is denied besides.' })),
}).annotate({ description: 'What it adds to one step of the template.' });
export type AddOnExtend = typeof AddOnExtend.Type;

/** What the add-on's versions renamed, each entry by the major it was made in. */
const AddOnUpgrade = Schema.Struct({
  renames: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        version: Schema.String.annotate({ description: 'The version the rename was made in, a major: x.0.0.' }),
        addOn: Schema.optionalKey(
          Schema.String.annotate({ description: 'The name the add-on had before; absent where it kept its name.' }),
        ),
        programs: Schema.optionalKey(
          Schema.Record(Schema.String, Schema.String).annotate({
            description: 'The name each program renamed has in this version, by the name it had; two may have become one.',
          }),
        ),
        settings: Schema.optionalKey(
          Schema.Array(
            Schema.Struct({
              from: Schema.String.annotate({ description: 'The setting that gave way, which this version no longer declares.' }),
              to: Schema.String.annotate({ description: 'The setting that took its place.' }),
              whenValue: Schema.optionalKey(
                Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]).annotate({
                  description:
                    'The one value of the old setting that is carried on, any other leaving the new one at its default; absent where each is.',
                }),
              ),
              valueOf: Schema.optionalKey(
                Schema.String.annotate({
                  description: "The setting whose value the new one takes; absent where it takes the old one's own.",
                }),
              ),
              says: Schema.optionalKey(
                Schema.String.annotate({ description: "What an upgrade's plan says beside it, in a sentence; absent where nothing." }),
              ),
            }),
          ).annotate({ description: 'The settings that gave way to others; absent where none did.' }),
        ),
      }),
    ).annotate({ description: 'What it renamed: the add-on itself, its programs, and its settings that gave way to others.' }),
  ),
}).annotate({ description: 'What an upgrade from an older version follows: the names it changed.' });

/** The manifest's spec, as written; a key it does not give is absent. */
export const AddOnSpec = Schema.Struct({
  version: Schema.optionalKey(Schema.String.annotate({ description: "The content's version." })),
  description: Schema.optionalKey(Schema.String.annotate({ description: 'What the add-on is.' })),
  icon: Schema.optionalKey(
    Schema.Struct({ path: Schema.String.annotate({ description: 'A file of the add-on, at its root: an SVG or a PNG.' }) }).annotate({
      description: 'The picture it is drawn by, as a file of the add-on.',
    }),
  ),
  needs: Schema.optionalKey(AddOnNeeds),
  blocks: Schema.optionalKey(AddOnBlocks),
  settings: Schema.optionalKey(
    Schema.Record(Schema.String, TemplateSetting).annotate({ description: 'The settings it declares, by name.' }),
  ),
  hires: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.String).annotate({ description: 'The agent that fills each <workflow>/<step> it brings.' }),
  ),
  insert: Schema.optionalKey(Schema.Array(AddOnInsert).annotate({ description: 'The steps it inserts, in order.' })),
  extend: Schema.optionalKey(
    Schema.Record(Schema.String, AddOnExtend).annotate({ description: 'What it adds to each <workflow>/<step> of the template.' }),
  ),
  upgrade: Schema.optionalKey(AddOnUpgrade),
}).annotate({
  description:
    "The add-on's manifest as written: its version, needs, blocks, settings, hires, the steps it inserts, those it extends and what it renamed.",
});
export type AddOnSpec = typeof AddOnSpec.Type;

/** An add-on's own picture, which it is drawn by in the Library: its type and its size. */
export const AddOnIcon = Schema.Struct({
  mediaType: Schema.Literals(['image/svg+xml', 'image/png']).annotate({ description: 'The type the picture is served as.' }),
  size: Schema.Finite.annotate({ description: "The picture's size, in bytes." }),
}).annotate({ description: 'Its picture, read at /api/addons/<name>/icon; absent where it names none, or one that is refused.' });
export type AddOnIcon = typeof AddOnIcon.Type;

/** What Nemia read of an add-on: where it is read from, its digest, what it brings, and each problem that stops it being read. */
export const AddOnStatus = Schema.Struct({
  source: Schema.String.annotate({ description: 'Where the add-on is read from.' }),
  digest: Schema.optionalKey(Schema.String.annotate({ description: "Its content's digest; absent where its tree does not read." })),
  icon: Schema.optionalKey(AddOnIcon),
  workflows: Schema.Array(Schema.String).annotate({ description: 'The names of the workflows it brings, sorted.' }),
  agents: Schema.Array(Schema.String).annotate({ description: 'The names of the agents it brings, sorted.' }),
  skills: Schema.Array(Schema.String).annotate({ description: 'The names of the skills it brings, sorted.' }),
  programs: Schema.Array(Schema.String).annotate({ description: 'The names of the programs it brings, sorted.' }),
  problems: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: 'Each problem that stops it being read or attached, as a person reads one.' }),
  ),
}).annotate({
  description: 'What Nemia read of the add-on: where it is read from, its digest, what it brings, and each problem that stops it.',
});
export type AddOnStatus = typeof AddOnStatus.Type;

/** An add-on, as an object. */
export const AddOn = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('AddOn').annotate({
    description: 'What the object is: an AddOn, a package Nemia builds in that extends a factory.',
  }),
  metadata: ObjectMeta,
  spec: AddOnSpec,
  status: AddOnStatus,
});
export type AddOn = typeof AddOn.Type;

/** A page of the add-ons. */
export const AddOnList = listOf('AddOn', AddOn);
export type AddOnList = typeof AddOnList.Type;
