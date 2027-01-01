/**
 * The views a proposal changes (`proposedViewsOf`), and the schema each one's fields are in (`proposedSchemaOf`), read off the specs the
 * proposal's fields are diffed from, whose shape is each kind's own. Pure.
 */
import { outputSchemaMerged } from 'objects';
import type { ProposalFields } from './useProposalFields';
import type { ViewKey } from './viewCheck.ts';
import { isObject, jsonRead, type JsonObject } from './api/viewJson.ts';

/** Who fills a proposed step, whose output's fields come first: an agent by its name, the factory's Hire of the step, or nobody. */
export type ProposedFiller = { readonly kind: 'agent'; readonly name: string } | { readonly kind: 'hire'; readonly name: string } | null;

/** One view a proposal writes or changes. */
export type ProposedView = {
  /** What holds it: an agent's name, or a workflow's. */
  readonly object: string;
  /** The step that names it; null for an agent's own. */
  readonly step: string | null;
  readonly view: ViewKey;
  /** The view as proposed. */
  readonly text: string;
  /** The output schema of what names it, as proposed; null where it names none. */
  readonly schema: string | null;
  /** Whether that schema is the definition's as it stands now, since the proposal leaves its text out. */
  readonly schemaNow: boolean;
  readonly filler: ProposedFiller;
};

/** The two keys that name a view, in the order they are drawn. */
const VIEWS: readonly ViewKey[] = ['view', 'gateView'];

/** A value as the text it is; null for any other. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : null);

/** A value as an object, empty for any other. */
const objectOf = (value: unknown) => (isObject(value) ? value : {});

/** What holds views: the text of each file its keys name, by the key, and who fills it. */
type Holder = { readonly files: Readonly<Record<'output' | ViewKey, string | null>>; readonly filler: ProposedFiller };

/** An agent's files, off its spec, which holds each beside its keys. */
const agentHolder = (spec: unknown) => {
  const fileOf = (key: string) => textOf(objectOf(objectOf(spec)[key]).text);
  return {
    files: { output: fileOf('output'), view: fileOf('view'), gateView: fileOf('gateView') },
    filler: null,
  } satisfies Holder as Holder;
};

/** The keys of a step sent as its whole file that hold one word each, read off its frontmatter. */
const wordsOfFile = (file: string) => {
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(file)?.[1] ?? '';
  return Object.fromEntries(
    [...head.matchAll(/^(output|view|gateView|agent|run):[ \t]*(["']?)(.+?)\2[ \t]*$/gm)].map(([, key = '', , value = '']) => [key, value]),
  );
};

/** Who fills a step: the agent its `agent:` names, else its Hire; nobody where it runs a command. */
const fillerOf = (workflow: string, step: string, keys: JsonObject) => {
  const agent = textOf(keys.agent);
  if (agent !== null) return { kind: 'agent', name: agent } satisfies ProposedFiller as ProposedFiller;
  if ((keys.run ?? null) !== null) return null satisfies ProposedFiller as ProposedFiller;
  return { kind: 'hire', name: `${workflow}.${step}` } satisfies ProposedFiller as ProposedFiller;
};

/** Each step of a workflow's spec by its name, with the files it names beside it. */
const stepHolders = (workflow: string, spec: unknown) => {
  const { nodes, files } = objectOf(spec);
  const beside = new Map((Array.isArray(files) ? files : []).map(objectOf).map((file) => [file.path, textOf(file.text)]));
  return new Map(
    (Array.isArray(nodes) ? nodes : []).map(objectOf).map((node) => {
      const keys = typeof node.file === 'string' ? wordsOfFile(node.file) : objectOf(node.keys);
      const fileOf = (key: string) => beside.get(keys[key]) ?? null;
      const name = String(node.name);
      return [
        name,
        {
          files: { output: fileOf('output'), view: fileOf('view'), gateView: fileOf('gateView') },
          filler: fillerOf(workflow, name, keys),
        } satisfies Holder,
      ];
    }),
  );
};

/** The holders of one object's spec: an agent alone, or each step of a workflow; none for another kind. */
const holdersOf = (kind: string, name: string, spec: unknown) => {
  if (spec === undefined) return new Map<string | null, Holder>();
  if (kind === 'Agent') return new Map<string | null, Holder>([[null, agentHolder(spec)]]);
  return kind === 'Workflow' ? new Map<string | null, Holder>(stepHolders(name, spec)) : new Map<string | null, Holder>();
};

/**
 * Whether the output schema of `step`, or of an agent where null, is the definition's as it stands now: the proposal leaves its text out,
 * and what it is set against is read live.
 * @param entry The proposal's change of the definition.
 * @param step The step; null for an agent's own.
 */
export const schemaIsNow = (entry: Pick<ProposalFields, 'object' | 'live' | 'after'>, step: string | null) => {
  const { object, live, after } = entry;
  if (object === undefined || !live) return false;
  const outputOf = (spec: unknown) => holdersOf(object.kind, object.metadata.name, spec).get(step)?.files.output ?? null;
  return outputOf(after) !== null && outputOf(object.spec) === null;
};

/**
 * Each view the proposal writes: one an agent or a step did not name before, or whose text it changes. One it takes away or leaves as it
 * is gives none, as does an object whose definition is still being read.
 * @param entries The proposal's changes, as `useProposalFields` read them.
 */
export const proposedViewsOf = (entries: readonly Pick<ProposalFields, 'object' | 'read' | 'live' | 'before' | 'after'>[]) =>
  entries.flatMap((entry) => {
    const { object, read, before, after } = entry;
    if (object === undefined || read !== 'ready') return [];
    const { name } = object.metadata;
    const was = holdersOf(object.kind, name, before);
    return [...holdersOf(object.kind, name, after)].flatMap(([step, { files, filler }]) =>
      VIEWS.flatMap((view) => {
        const text = files[view];
        if (text === null || text === was.get(step)?.files[view]) return [];
        return [
          { object: name, step, view, text, schema: files.output, schemaNow: schemaIsNow(entry, step), filler } satisfies ProposedView,
        ];
      }),
    );
  });

/** A schema's text as the merge takes it: its object, its fields among it, or why it is none. */
const schemaRead = (text: string | null, whose: string) => {
  if (text === null) return { schema: undefined };
  const read = jsonRead(text);
  if ('trouble' in read) return { trouble: `${whose} schema does not read. ${read.trouble}` };
  const { properties, required } = read.value;
  return {
    schema: {
      ...read.value,
      properties: objectOf(properties),
      required: Array.isArray(required) ? required.map(String) : [],
    },
  };
};

/**
 * The output schema a proposed view's fields are in: its agent's and its step's as one, as the loader merges them; or why there is none.
 * @param agent The text of the schema of the agent that fills the step; null where none does, or where it declares none.
 * @param own The text of the schema of what names the view; null where it names none.
 */
export const proposedSchemaOf = (agent: string | null, own: string | null) => {
  const [first, last] = [schemaRead(agent, "The agent's"), schemaRead(own, 'Its')];
  const trouble = first.trouble ?? last.trouble;
  if (trouble !== undefined) return { trouble };
  const schema = outputSchemaMerged(first.schema, last.schema);
  return schema === undefined ? { trouble: 'It has no output schema.' } : { schema };
};
