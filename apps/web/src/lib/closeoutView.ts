/**
 * A closeout's view: what a step's author wants a person to read of its closeout, as data. A view is a json-render spec over the
 * closeout (`viewStateOf`), built only of the parts the catalog names (`VIEW_CATALOG`), and read-only: one that acts is refused. It is
 * resolved here into a tree of parts with their props (`resolvedViewOf`), which each surface draws with its own components, so the
 * catalog is the contract and no surface reads a spec itself. A prototype: the catalog and its check belong behind the api once a
 * template carries a view.
 */
import { defineCatalog, evaluateStaticSpec, type ResolvedNode, type Spec } from '@json-render/core';
import { schema } from '@json-render/react/schema';
import { z } from 'zod';

/** A view, as its author writes it: json-render's flat map of elements under a root. */
export type CloseoutViewSpec = Spec;

/** A part of a view once resolved: the part's name, its props with every path read, and its children; or why it does not draw. */
export type ViewNode = ResolvedNode;

/** The space between a stack's children. */
const GAPS = ['small', 'medium', 'large'] as const;

/** The parts a view may name, each with the props it takes. Display only: no part takes an event. */
const VIEW_CATALOG = defineCatalog(schema, {
  components: {
    Stack: {
      props: z.object({ gap: z.enum(GAPS).nullable() }),
      slots: ['default'],
      description: 'Its children in a column, one under the other.',
    },
    Row: {
      props: z.object({}),
      slots: ['default'],
      description: 'Its children side by side, wrapping.',
    },
    Section: {
      props: z.object({ title: z.string() }),
      slots: ['default'],
      description: 'Its children under a title.',
    },
    Disclosure: {
      props: z.object({ title: z.string(), count: z.number().nullable() }),
      slots: ['default'],
      description: 'Its children closed behind a title and a count.',
    },
    Prose: {
      props: z.object({ text: z.string() }),
      description: 'A text, read as markdown.',
    },
    Stat: {
      props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]) }),
      description: 'A figure under its label.',
    },
    Link: {
      props: z.object({ label: z.string(), href: z.string() }),
      description: 'A link out, opened in a new tab.',
    },
    Field: {
      props: z.object({ name: z.string() }),
      description: 'A field of the output, by its own widget.',
    },
  },
  actions: {},
});

/** What a view may compute of the closeout: `count`, how many items a list holds. */
const VIEW_FUNCTIONS = {
  count: (args: Record<string, unknown>) => (Array.isArray(args.of) ? args.of.length : 0),
};

/**
 * What a view reads, by JSON Pointer: the step's output under `/output/<field>` and the values it handed on under `/values/<name>`.
 * @param output The closeout's output, by field.
 * @param values The values the step handed on, each a name and its value.
 */
export const viewStateOf = (output: Readonly<Record<string, unknown>>, values: ReadonlyArray<{ name: string; value: unknown }>) => ({
  output: { ...output },
  values: Object.fromEntries(values.map((v) => [v.name, v.value])),
});

/** The most parts a resolved view may hold: a view that repeats over a long list is cut there. */
const MAX_NODES = 500;

/**
 * A view resolved against a closeout: its tree of parts (`root`), each prop's path read, a part the catalog does not name or one that
 * acts left as an error node in its place; or no tree and `refused`, why, where the spec is no view at all (no root, a cycle, too many
 * parts).
 * @param spec The view, as its author wrote it.
 * @param state What it reads (`viewStateOf`).
 */
export function resolvedViewOf(spec: CloseoutViewSpec, state: ReturnType<typeof viewStateOf>) {
  const result = evaluateStaticSpec(spec, {
    state,
    catalog: VIEW_CATALOG,
    functions: VIEW_FUNCTIONS,
    clientFeatures: 'error',
    maxNodes: MAX_NODES,
  });
  if (result.status === 'fatal') return { root: null, refused: result.issue.message };
  if (result.root === null) return { root: null, refused: 'The view draws nothing.' };
  return { root: result.root, refused: null };
}

/** Why a part of a view does not draw, in a sentence a person reads. */
const REASONS: Record<string, string> = {
  unknown_component: 'names a part the board does not have',
  client_feature: 'acts, and a view only shows',
  invalid_props: 'gives its part props the part does not take',
};

/**
 * Each part of a resolved view that does not draw, as a sentence: which element, and why.
 * @param node The resolved view's root.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export function viewIssuesOf(node: ViewNode): string[] {
  if (node.status === 'error') {
    const { elementKey, elementType, code, message } = node.issue;
    const named = elementType === undefined ? `\`${elementKey ?? node.key}\`` : `\`${elementKey ?? node.key}\` (${elementType})`;
    return [`${named} ${REASONS[code] ?? message}.`];
  }
  return [...(node.children ?? []), ...Object.values(node.slots ?? {}).flat()].flatMap(viewIssuesOf);
}

/**
 * The view of a closeout whose step has none: each field that holds something under its title, drawn by its own widget, in the order
 * the step declares them.
 * @param fields The names of the fields that hold something, each with the title to say it by.
 */
export function defaultViewOf(fields: ReadonlyArray<{ name: string; title: string }>) {
  const elements: CloseoutViewSpec['elements'] = {
    root: { type: 'Stack', props: { gap: 'large' }, children: fields.map((f) => `section:${f.name}`) },
  };
  for (const field of fields) {
    elements[`section:${field.name}`] = { type: 'Section', props: { title: field.title }, children: [`field:${field.name}`] };
    elements[`field:${field.name}`] = { type: 'Field', props: { name: field.name }, children: [] };
  }
  return { root: 'root', elements } satisfies CloseoutViewSpec;
}
