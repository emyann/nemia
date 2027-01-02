/**
 * A factory's proposals, as the board reads and judges them (`apps/api/src/proposals/`): the factory's proposals
 * (`proposalsQuery`), each as the JSON list serves it, without its objects' specs; those that wait (`waitingProposalsQuery`),
 * each a row of the list's `Table` (`ProposalRow`), so the sidebar's count reads none of their objects; one proposal whole
 * (`proposalQuery`), its approval, its decline and the proposal of its undo, the person's; and a definition a proposal changes
 * as it stands now (`definitionNowQuery`), which its diff reads until it applies. The board sends no session token, so every write
 * is the person's.
 */
import { queryOptions } from '@tanstack/react-query';
import { Schema } from 'effect';
import { type Decided, PROPOSAL_PHASES, type ProposableKind, type ProposalPhase, type TableColumnDefinition } from 'objects';
import { pace } from '../feed.ts';
import { decoded } from './read.ts';
import { readGone, retryUnlessGone } from './gone.ts';
import { agents, factories, hires, libraryAdds, mcpServers, proposals, roleBindings, roles, skills, workflows } from './objects.ts';

/**
 * The key of the factory `factory`'s proposals, which a judgement invalidates with every key under it (`waitingProposalsKey`).
 * @param factory The factory's name.
 */
export const proposalsKey = (factory: string) => ['proposals', factory] as const;

/** The selector of the proposals that wait on an approval, as a ProposalList's `?fieldSelector=` spells it. */
export const WAITING_SELECTOR = 'status.phase=waiting';

/**
 * The key of the factory `factory`'s proposals that wait, under its proposals' (`proposalsKey`), so a judgement reads it again.
 * @param factory The factory's name.
 */
const waitingProposalsKey = (factory: string) => [...proposalsKey(factory), 'waiting'] as const;

/**
 * The key of the proposal `name` of `factory`, which a judgement sets from its answer.
 * @param factory The factory's name.
 * @param name The proposal's name.
 */
export const proposalKey = (factory: string, name: string) => ['proposal', factory, name] as const;

/** A proposal as its list's row: its name, its phase, whether it widens access, its title, and when it was made. */
type ProposalRow = {
  readonly name: string;
  readonly phase: ProposalPhase;
  readonly widens: boolean;
  readonly title: string;
  readonly creationTimestamp: string;
};

/** What the board reads of a row: its cells by their column's name, and its object's metadata. */
const ProposalRowRead = Schema.Struct({
  Name: Schema.String,
  Phase: Schema.Literals(PROPOSAL_PHASES),
  Widens: Schema.Boolean,
  Title: Schema.String,
  metadata: Schema.Struct({ creationTimestamp: Schema.String }),
});

/** A row's object as the board reads it: where it carries metadata, that metadata. */
const metadataOf = (object: unknown) => (typeof object === 'object' && object !== null ? Reflect.get(object, 'metadata') : undefined);

/**
 * The rows of the factory `factory`'s proposals that `fieldSelector` keeps, every one for none, each decoded (`decoded`): a row the board
 * does not read is an `UnreadAnswer` naming its key.
 */
async function proposalRows(factory: string, fieldSelector?: string) {
  const route = `GET /api/namespaces/${factory}/proposals`;
  const table = await proposals.table(factory, fieldSelector);
  return table.items.map((row, at) => {
    const value = Object.fromEntries([
      ...table.columnDefinitions.map((column: TableColumnDefinition, i) => [column.name, row.cells[i]] as const),
      ['metadata', metadataOf(row.object)],
    ]);
    const read = decoded(`${route} (row ${at})`, ProposalRowRead, value);
    return {
      name: read.Name,
      phase: read.Phase,
      widens: read.Widens,
      title: read.Title,
      creationTimestamp: read.metadata.creationTimestamp,
    } satisfies ProposalRow;
  });
}

/**
 * The proposals of the factory `factory`, in the api's order, each as the JSON list serves it (no objects' specs, the lines each change
 * adds and removes): polled, since an agent proposes and a run's end applies.
 * @param factory The factory's name.
 */
export const proposalsQuery = (factory: string) =>
  queryOptions({
    queryKey: proposalsKey(factory),
    queryFn: async () => (await proposals.list(factory)).items,
    refetchInterval: () => pace(15_000),
  });

/**
 * The proposals of the factory `factory` that wait on an approval (`WAITING_SELECTOR`), asked of the api by phase, as rows of the list's
 * `Table`, so a reader that counts them never reads a proposal's objects: the sidebar's line. Polled as the whole list is.
 * @param factory The factory's name.
 */
export const waitingProposalsQuery = (factory: string) =>
  queryOptions({
    queryKey: waitingProposalsKey(factory),
    queryFn: () => proposalRows(factory, WAITING_SELECTOR),
    refetchInterval: () => pace(15_000),
  });

/**
 * The proposal `name` of `factory`: polled, and not asked again where the api answers it is not there (`retryUnlessGone`), whose retry is
 * typed by an `Error` here so the query's error stays one.
 * @param factory The factory's name.
 * @param name The proposal's name.
 */
export const proposalQuery = (factory: string, name: string) =>
  queryOptions({
    queryKey: proposalKey(factory, name),
    queryFn: () => proposals.get(factory, name),
    refetchInterval: () => pace(15_000),
    retry: (failures: number, error: Error) => retryUnlessGone(failures, error),
  });

/**
 * Approve the proposal `name` of `factory`, the person's: the proposal as it then reads. Rejects with a `WriteRefusal`.
 * @param factory The factory's name.
 * @param name The proposal's name.
 * @param decided Whose decision it is.
 */
export const approveProposal = (factory: string, name: string, decided: Decided) => proposals.approve(factory, name, decided);

/**
 * Decline the proposal `name` of `factory`, the person's: the proposal as it then reads. Rejects with a `WriteRefusal`.
 * @param factory The factory's name.
 * @param name The proposal's name.
 * @param decided Whose decision it is.
 * @param message Why, in the person's words; none where they gave none.
 */
export const declineProposal = (factory: string, name: string, decided: Decided, message?: string) =>
  proposals.decline(factory, name, { decided, ...(message === undefined ? {} : { message }) });

/**
 * Propose the undo of the applied proposal `name` of `factory`, the person's: the new proposal, waiting. Rejects with a `WriteRefusal`.
 * @param factory The factory's name.
 * @param name The applied proposal's name.
 */
export const undoProposal = (factory: string, name: string) => proposals.undo(factory, name);

/**
 * The parts of the factory `name` a proposal of it may change, as they stand now, in the shape the proposal carries them: its workflows
 * and its settings from its spec, and its rules and its instruction from its words, each left out where it has none; and, where asked,
 * the text of each file of its home.
 * @param name The factory's name.
 * @param home Whether its home's files are read: a proposal that removes some of them asks it.
 */
async function factoryNow(name: string, home: boolean) {
  const [factory, words, held] = await Promise.all([factories.get(name), factories.words(name), home ? factories.home(name) : undefined]);
  return {
    workflows: [...(factory.spec.workflows ?? [])],
    ...(words.rules.words !== null && { rules: words.rules.words }),
    ...(words.instruction.words !== null && { instruction: words.instruction.words }),
    ...(factory.spec.settings !== undefined && { settings: { ...factory.spec.settings } }),
    ...(held !== undefined && { homeFiles: Object.fromEntries(held.files.map((file) => [file.path, homeText(file.content)])) }),
  };
}

/** The text `content` holds in base64, or that it holds none. */
function homeText(content: string) {
  const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return `(not text: ${bytes.length} bytes)\n`;
  }
}

/** The spec of a factory's definition of each kind a proposal carries, read as it stands now; undefined where none is there. */
const SPEC_NOW: Record<ProposableKind, (factory: string, name: string, home: boolean) => Promise<unknown>> = {
  Workflow: async (factory, name) => (await workflows.get(factory, name)).spec,
  Agent: async (factory, name) => (await agents.get(factory, name)).spec,
  Skill: async (factory, name) => (await skills.get(factory, name)).spec,
  Hire: async (factory, name) => (await hires.get(factory, name)).spec,
  Factory: async (_factory, name, home) => factoryNow(name, home),
  McpServer: async (factory, name) => (await mcpServers.list(factory)).items.find((s) => s.metadata.name === name)?.spec,
  LibraryAdd: async (factory, name) => (await libraryAdds.list(factory)).find((a) => a.metadata.name === name)?.spec,
  Role: async (factory, name) => (await roles.list(factory)).items.find((r) => r.metadata.name === name)?.spec,
  RoleBinding: async (factory, name) => (await roleBindings.list(factory)).items.find((b) => b.metadata.name === name)?.spec,
};

/**
 * The key of the definition `kind` `name` of `factory` as it stands now.
 * @param factory The factory's name.
 * @param kind The definition's kind, as a proposal's object names it.
 * @param name The definition's name.
 * @param home Whether a Factory is read with its home's files.
 */
export const definitionNowKey = (factory: string, kind: ProposableKind, name: string, home = false) =>
  ['definition-now', factory, kind, name, ...(home ? ['home'] : [])] as const;

/**
 * The spec of the definition `kind` `name` of `factory` as it stands now, null where none is there (the api's 404 among it): the side a
 * proposal's diff reads as it stood until the proposal applies and keeps its own (`status.before`). Polled as the proposal is.
 * @param factory The factory's name.
 * @param kind The definition's kind, as a proposal's object names it.
 * @param name The definition's name.
 * @param home Whether a Factory is read with its home's files, which a proposal that removes some of them shows whole.
 */
export const definitionNowQuery = (factory: string, kind: ProposableKind, name: string, home = false) =>
  queryOptions({
    queryKey: definitionNowKey(factory, kind, name, home),
    queryFn: () =>
      SPEC_NOW[kind](factory, name, home).then(
        (spec) => spec ?? null,
        (error: unknown) => {
          if (readGone(error)) return null;
          throw error;
        },
      ),
    refetchInterval: () => pace(15_000),
  });
