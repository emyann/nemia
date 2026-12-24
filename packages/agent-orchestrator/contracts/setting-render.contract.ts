/**
 * What the render of a factory's template makes of one setting (`settingRendered`, src/factory/applied/settings.ts), from what the
 * template declares of it, what a workflow the factory offers beside the template's own declares of it (a builtin's page, a
 * repository's, one the person added to the tree), and how a value reached it: `set`, asked now by a `--set` or read off the factory's
 * file by the controller, which must name something; `held`, the factory's own as an upgrade carries it to another version, which may
 * name nothing any longer; or `none`. One value serves every reader of a name, so where both declare it the template's declaration is
 * the one it is read by, and a workflow that declares it otherwise refuses to load, by its name (`settingValue`). An offered
 * workflow's setting is the factory's to hold and the workflow's to default: the render carries a value given and never asks for one.
 * Pure: the caller reads the declarations, reads the value as the type says, and words the refusal.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SettingDeclared, SettingType, SettingValue } from './setting-value.contract.ts';

/** How a value reached the render: asked for by name, carried over from the factory as it is, or none given. */
export type SettingGiven = 'set' | 'held' | 'none';

/** What the render makes of a setting: the value given read as `type`, the template's default, nothing, or why it is refused. */
export type SettingRendered =
  | { readonly kind: 'typed'; readonly type: SettingType }
  | { readonly kind: 'default'; readonly value: SettingValue }
  | { readonly kind: 'left' }
  | { readonly kind: 'dropped' }
  | { readonly kind: 'refused'; readonly reason: 'undeclared' | 'unset' };

/** Whether `declared` has no default, or one that equals itself: no law of equality could keep a NaN. */
const comparable = (declared: SettingDeclared | undefined) =>
  declared === undefined || declared.default === undefined || declared.default === declared.default;

/** Whether `out` reads the value given as `type`. */
const typedAs = (out: SettingRendered, type: SettingType) => out.kind === 'typed' && out.type === type;

const settingRenderedSpec = spec<
  (template: SettingDeclared | undefined, offered: SettingDeclared | undefined, given: SettingGiven) => SettingRendered
>({
  requires: ({ input: [template] }) => comparable(template),
  ensures: {
    templateTypes: {
      description: 'A value given to a setting the template declares is read by its declaration, whatever an offered workflow declares',
      condition: ({ input: [template, , given], output }) => template === undefined || given === 'none' || typedAs(output, template.type),
    },
    offeredTypes: {
      description: 'A value given to a setting only an offered workflow declares is kept, read by the declaration of that workflow',
      condition: ({ input: [template, offered, given], output }) =>
        template !== undefined || offered === undefined || given === 'none' || typedAs(output, offered.type),
    },
    templateDefaults: {
      description: 'A setting the template declares and nobody gives takes its default',
      condition: ({ input: [template, , given], output }) =>
        template === undefined ||
        given !== 'none' ||
        template.default === undefined ||
        (output.kind === 'default' && output.value === template.default),
    },
    templateRequires: {
      description: 'A setting the template declares with no default and nobody gives is refused as unset',
      condition: ({ input: [template, , given], output }) =>
        template === undefined ||
        given !== 'none' ||
        template.default !== undefined ||
        (output.kind === 'refused' && output.reason === 'unset'),
    },
    offeredNeverAsked: {
      description: "An offered workflow's setting nobody gives is left to the workflow: no default written, no value asked for",
      condition: ({ input: [template, , given], output }) => template !== undefined || given !== 'none' || output.kind === 'left',
    },
    undeclaredRefused: {
      description: 'A value asked for by name that neither the template nor an offered workflow declares is refused as undeclared',
      condition: ({ input: [template, offered, given], output }) =>
        template !== undefined || offered !== undefined || given !== 'set' || (output.kind === 'refused' && output.reason === 'undeclared'),
    },
    undeclaredDropped: {
      description: 'A value carried over that neither the template nor an offered workflow declares is dropped',
      condition: ({ input: [template, offered, given], output }) =>
        template !== undefined || offered !== undefined || given !== 'held' || output.kind === 'dropped',
    },
  },
});

/** `settingRendered`'s type, which src/factory/applied/settings.ts takes. */
export type SettingRenderedOf = Implementation<typeof settingRenderedSpec>;
