/**
 * The ways out of a refused start or filing, as the refusal carries them (`details.remedies`): one builder for each thing that refuses,
 * given what it refused and what there is to choose from. The verb that refuses calls it beside its message, which then says only what went
 * wrong. A way out is commands of the commands table, the refused call made again with what changes in it, or a hint where no command is
 * the fix; each is judged as it is built (`refusalRemedies`), so one that names what the table no longer has is left out. Pure.
 */
import type { ProductsFate } from 'objects';
import {
  ACT_WORDS,
  type Act,
  type ActArgument,
  DEFAULT_NAMESPACE,
  fixLines,
  type RefusalFix,
  refusalRemedies,
  type StatusDetails,
} from 'objects';

/** The call that was refused, as far as the refusal knows it: its command, and the arguments that name what it is about. */
export type RefusedCall = { readonly command: string; readonly args: Act['args'] };

/** The call of a run started from a brief: the refusal does not hold what was typed. */
export const START_CALL: RefusedCall = { command: 'start', args: {} };

/** What says who started a run: the card it came from, the workflow node or the schedule that started it. */
type StartedFrom = { readonly from?: { readonly inbox: string } | undefined; readonly startedBy?: unknown; readonly scheduled?: unknown };

/**
 * The call that starts a run, where a person or an agent made one: a card's by its name, none for a workflow's node or a schedule.
 * @param start What the start is told of who started it.
 */
export const startCallOf = (start: StartedFrom) => {
  const { from, startedBy, scheduled } = start;
  if (startedBy !== undefined || scheduled !== undefined) return undefined;
  const call: RefusedCall = from === undefined ? START_CALL : cardStartCall(from.inbox);
  return call;
};

/** The call of a new card filed. */
export const FILE_CALL: RefusedCall = { command: 'inbox add', args: {} };

/**
 * The call that starts a card.
 * @param card The card's name.
 */
export const cardStartCall = (card: string) => ({ command: 'start', args: { brief: { value: card } } }) satisfies RefusedCall;

/**
 * The call that queues a card.
 * @param card The card's name.
 */
export const queueCall = (card: string) => ({ command: 'inbox queue', args: { name: { value: card } } }) satisfies RefusedCall;

/**
 * The call that sends a card, or a run with no card, on.
 * @param of Whether a card or a run is sent on.
 * @param name The card's name, or the run's id.
 */
export const resendCall = (of: 'Card' | 'Run', name: string) => {
  const call: RefusedCall =
    of === 'Card' ? { command: 'inbox resend', args: { name: { value: name } } } : { command: 'resend', args: { runId: { value: name } } };
  return call;
};

/**
 * The call that edits an object's labels.
 * @param object The object, as `<resource>/<name>`.
 */
export const labelCall = (object: string) => ({ command: 'label', args: { resource: { value: object } } }) satisfies RefusedCall;

/** The key each command takes a workflow under, where it is not `workflow`. */
const workflowKey = (call: RefusedCall) => (call.command === 'start' ? 'workflows' : 'workflow');

/** The key each command takes a label under. */
const labelArgument = (call: RefusedCall) => (call.command === 'label' ? 'labels' : 'label');

/**
 * `call` made again with `args` changed, the items of `was` replaced; nothing where no call was made.
 * @param call The call refused; undefined where none was made.
 * @param args The arguments that change, by the command's keys.
 * @param was The item each replaces, of an argument given several times.
 */
export const again = (call: RefusedCall | undefined, args: Act['args'] = {}, was?: Readonly<Record<string, string>>) =>
  call === undefined
    ? {}
    : { again: { command: call.command, args: { ...call.args, ...args }, ...(was === undefined ? {} : { was: { ...was } }) } };

/**
 * The ways out of a refusal about a factory's Secret: the ones it has read, and a key of it set, the value given on stdin.
 * @param factory The factory the Secret is of.
 * @param name The Secret's name; undefined where what was given is none.
 */
export const secretFixes = (factory: string, name?: string) =>
  served(
    [
      {
        name: 'Set a key',
        acts: [
          {
            command: 'factory secret set',
            args: { factory: { value: factory }, secret: name === undefined ? { open: 'secret' } : { value: name }, key: { open: 'key' } },
          },
        ],
      },
      { name: 'Read its Secrets', acts: [{ command: 'get', args: { resource: { value: 'secrets' } } }] },
    ],
    factory,
  );

/**
 * The command that opens a factory in the person's editor.
 * @param factory The factory's name.
 */
export const editFactory = (factory: string) => ({ command: 'edit', args: { resource: { value: `factories/${factory}` } } }) satisfies Act;

/**
 * A factory's delete refused for its runs that are not finished: the same delete, which cancels them first.
 * @param factory The factory's name.
 * @param products What the refused delete does with the files.
 */
export const deleteUnfinishedFixes = (factory: string, products: ProductsFate) =>
  served([
    {
      name: 'Cancel the runs and delete it',
      acts: [
        {
          command: 'delete',
          args: {
            resource: { value: `factories/${factory}` },
            ...(products === 'delete' ? { products: { value: products } } : {}),
            cancelRuns: { value: true },
          },
        },
      ],
    },
  ]);

/** Reads the factories there are. */
const READ_FACTORIES: RefusalFix = { name: 'Read the factories', acts: [{ command: 'get', args: { resource: { value: 'factories' } } }] };

/** A factory whose delete is under way, started in or made again: another named, among those there are. */
export const factoryGoingFixes = () => served([READ_FACTORIES]);

/**
 * A factory's delete read where none was asked: the delete asked.
 * @param factory The factory's name.
 */
export const noDeletionFixes = (factory: string) =>
  served([{ name: 'Delete the factory', acts: [{ command: 'delete', args: { resource: { value: `factories/${factory}` } } }] }]);

/** A stop of a scan of the disk where none runs: a scan started. */
export const noScanFixes = () => served([{ name: 'Start a scan', acts: [{ command: 'server scan', args: {} }] }]);

/**
 * A run's name that files kept of a deleted run hold: the files listed, to be removed or left.
 * @param run The run's id.
 */
export const nameKeptFixes = (run: string) =>
  served([
    {
      name: 'List the files kept',
      acts: [
        {
          command: 'get',
          args: {
            resource: { value: 'products' },
            allNamespaces: { value: true },
            fieldSelector: { value: `spec.run=${run},status.owner=removed` },
          },
        },
      ],
    },
  ]);

/**
 * A run's delete that could not list the files it was to keep: the same delete, which removes them.
 * @param run The run's id.
 */
export const filesUnreadFixes = (run: string) =>
  served([
    { name: 'Delete it again', hint: 'Make the files readable, then delete the run again.' },
    {
      name: 'Delete it with its files',
      acts: [{ command: 'delete', args: { resource: { value: `runs/${run}` }, products: { value: 'delete' } } }],
    },
  ]);

/** Files an idea as a card. */
const fileACard: RefusalFix = { name: 'File the idea as a card', acts: [{ command: 'inbox add', args: { idea: { open: 'idea' } } }] };

/**
 * One of `names`, in order, each once.
 * @param names The values to choose from.
 */
export const oneOf = (names: readonly string[]) => ({ choice: [...new Set(names)].sort() }) satisfies ActArgument;

/**
 * `fixes` served in `namespace`, the default one where a refusal is about no factory.
 * @param fixes The ways out, the recommended one first.
 * @param namespace The factory the refusal is about.
 */
export const served = (fixes: readonly RefusalFix[], namespace: string = DEFAULT_NAMESPACE) =>
  refusalRemedies(ACT_WORDS, fixes, namespace) satisfies StatusDetails['remedies'];

/** Names a workflow the factory offers, in the call made again; nothing where it offers none. */
const pickWorkflow = (call: RefusedCall | undefined, offered: readonly string[]) =>
  call === undefined || offered.length === 0 ? [] : [{ name: 'Pick a workflow', ...again(call, { [workflowKey(call)]: oneOf(offered) }) }];

/**
 * A workflow its factory does not offer: one it offers, or the factory made to offer it.
 * @param factory The factory, by its name and the workflows it offers.
 * @param call The call refused; undefined where no call named the workflow, as a workflow's own node.
 */
export const unofferedFixes = (factory: { readonly name: string; readonly workflows: readonly string[] }, call?: RefusedCall) =>
  served(
    [...pickWorkflow(call, factory.workflows), { name: 'Attach the workflow', acts: [editFactory(factory.name)], ...again(call) }],
    factory.name,
  );

/**
 * A card with no workflow to start it on: one its factory offers, or words where it offers none.
 * @param call The call refused.
 * @param offered The workflows its factory offers; undefined where the card has no factory, and any may be named.
 */
export const noWorkflowFixes = (call: RefusedCall, offered: readonly string[] | undefined) =>
  served(
    offered === undefined
      ? [{ name: 'Name a workflow', ...again(call, { [workflowKey(call)]: { open: 'workflow' } }) }]
      : offered.length > 0
        ? pickWorkflow(call, offered)
        : [{ name: 'Attach a workflow first', hint: 'There is no workflow to name yet: attach one to its factory, then name it.' }],
  );

/** Files a factory on a repository, then makes it offer a workflow. */
const fileAFactory = (call?: RefusedCall) => {
  const fix: RefusalFix = {
    name: 'Make a factory',
    acts: [
      { command: 'factory add', args: { name: { open: 'factory' }, volumes: { open: 'folder:rw' } } },
      { command: 'edit', args: { resource: { open: 'factories/name' } } },
    ],
    ...again(call, { factory: { open: 'factory' } }),
  };
  return fix;
};

/**
 * A start in no factory, or in the default one: a factory named, or one made.
 * @param call The call refused.
 * @param names The factories there are to name.
 */
export const noFactoryFixes = (call: RefusedCall, names: readonly string[]) =>
  served([...(names.length > 0 ? [{ name: 'Pick a factory', ...again(call, { factory: oneOf(names) }) }] : []), fileAFactory(call)]);

/**
 * A folder several factories work on: one of them named.
 * @param call The call refused.
 * @param names The factories that work on the folder.
 */
export const severalFactoriesFixes = (call: RefusedCall, names: readonly string[]) =>
  served([{ name: 'Pick a factory', ...again(call, { factory: oneOf(names) }) }]);

/**
 * A card with no factory, queued: the line to write, since the command that queues takes no factory.
 * @param file The card's file.
 * @param names The factories there are to name.
 */
export const queueFactoryFixes = (file: string, names: readonly string[]) =>
  served(
    names.length > 0
      ? [
          {
            name: 'Name its factory',
            hint: `Write \`factory: <name>\` in ${file}, one of ${[...names].sort().join(', ')}, then queue the card again.`,
          },
        ]
      : [fileAFactory()],
  );

/**
 * A card a run was started from: sent on, or its idea filed again.
 * @param card The card's name.
 * @param factory The card's factory, undefined for none.
 */
export const startedFixes = (card: string, factory?: string) =>
  served([{ name: 'Send the card on', acts: [{ command: 'inbox resend', args: { name: { value: card } } }] }, fileACard], factory);

/**
 * A card queued already: taken out of the queue, then queued again.
 * @param card The card's name.
 * @param factory The card's factory, undefined for none.
 */
export const queuedFixes = (card: string, factory?: string) =>
  served(
    [
      {
        name: 'Queue it again',
        acts: [{ command: 'inbox queue', args: { name: { value: card }, off: { value: true } } }],
        ...again(queueCall(card)),
      },
    ],
    factory,
  );

/** How each command that is given a card names it, left for the person to fill in. */
const CARD_NAMED = {
  start: { brief: { open: 'card' } },
  'inbox queue': { name: { open: 'card' } },
  'inbox resend': { name: { open: 'card' } },
  label: { resource: { open: 'cards/name' } },
} satisfies Readonly<Record<string, Act['args']>>;

/** The argument each command that acts on a run names it by, left open. */
const RUN_NAMED = {
  resend: { runId: { open: 'run' } },
  label: { resource: { open: 'runs/id' } },
} satisfies Readonly<Record<string, Act['args']>>;

/**
 * No run of the id given: another named in the call made again.
 * @param command The command refused.
 */
export const unknownRunFixes = (command: keyof typeof RUN_NAMED) =>
  served([{ name: 'Name another run', ...again({ command, args: {} }, RUN_NAMED[command]) }]);

/**
 * A file of a run still in play, asked away: it waits for the run, or the run is ended first.
 * @param run The run's id.
 */
export const runInPlayFixes = (run: string) =>
  served([
    { name: 'Wait for the run', hint: 'Remove the file again once the run has finished and is closed, a few seconds after.' },
    { name: 'End the run first', acts: [{ command: 'cancel', args: { runId: { value: run } } }] },
  ]);

/** Files no run, card or proposal names, which only a person lets go: the command that lists them and asks. */
export const strayFixes = () =>
  served([
    {
      name: 'Have a person remove them',
      acts: [{ command: 'prune', args: { strays: { value: true } } }],
    },
  ]);

/** No product of the name given: words, since a list is read to find another. */
export const noProductFixes = () =>
  served([{ name: 'Name another file', hint: 'List the products again, of its run or its factory, and take the name the list gives.' }]);

/**
 * No card of the name given: another named in the call made again, or the idea filed.
 * @param command The command refused; undefined where a card was written and only filing one is left.
 */
export const noCardFixes = (command?: keyof typeof CARD_NAMED) =>
  served([
    ...(command === undefined ? [] : [{ name: 'Name another card', ...again({ command, args: {} }, CARD_NAMED[command]) }]),
    fileACard,
  ]);

/**
 * A card to hand a run that the inbox does not have: another in its place, or the idea filed.
 * @param call The start refused.
 * @param card The name given.
 */
export const noHandedCardFixes = (call: RefusedCall | undefined, card: string) =>
  served([{ name: 'Name another card', ...again(call, { cards: { open: 'card' } }, { cards: card }) }, fileACard]);

/** A run of no card, of a workflow with a node that sends its card back: the idea filed as one, which is then started. */
export const cardlessFixes = () => served([fileACard]);

/**
 * A run a start waits on, or is handed, that the store does not have: another in its place.
 * @param call The start refused; undefined where no command named the run, a card's line say.
 * @param key The start's argument the run was given in.
 * @param run The id given.
 */
export const noRunFixes = (call: RefusedCall | undefined, key: 'after' | 'context', run: string) =>
  call === undefined
    ? cardRunFixes(run)
    : served([{ name: 'Name another run', ...again(call, { [key]: { open: 'run' } }, { [key]: run }) }]);

/**
 * A run a card's line names, that the store does not have: words, since the line is what changes.
 * @param run The id written.
 */
export const cardRunFixes = (run: string) =>
  served([{ name: 'Name another run', hint: `Write the id of a run the store has in place of ${run}, or take it out.` }]);

/** A label refused: its key, its value and the values its key takes. */
type LabelRefused = { readonly key: string; readonly value: string; readonly takes: readonly string[] };

/**
 * Labels a factory does not take: for each, a value it does take, in the call made again or, where no call gave it, in words.
 * @param factory The factory's name.
 * @param refused The labels refused, each with the values its key takes.
 * @param call The call refused; undefined where the label came by no command.
 */
export const labelFixes = (factory: string, refused: readonly LabelRefused[], call?: RefusedCall) =>
  served(
    refused.map(({ key, value, takes }) => {
      const name = refused.length === 1 ? 'Pick a value' : `Pick a value for ${key}`.slice(0, 60);
      if (call === undefined) return { name, hint: `Give ${key} one of ${takes.join(', ')}, or leave it out.` };
      const choice = takes.map((one) => `${key}=${one}`);
      return { name, ...again(call, { [labelArgument(call)]: { choice } }, { [labelArgument(call)]: `${key}=${value}` }) };
    }),
    factory,
  );

/**
 * A factory whose rules do not read: the rules cleared.
 * @param factory The factory's name.
 * @param call The start refused.
 */
export const rulesFixes = (factory: string, call?: RefusedCall) =>
  served(
    [
      {
        name: 'Clear the rules',
        acts: [{ command: 'factory words', args: { factory: { value: factory }, clearRules: { value: true } } }],
        ...again(call),
      },
    ],
    factory,
  );

/**
 * A server the factory added from the library, which its record does not hold: the add taken off.
 * @param factory The factory's name.
 * @param server The server's name.
 */
export const libraryServerFixes = (factory: string, server: string) =>
  served(
    [
      {
        name: 'Take it off the factory',
        acts: [{ command: 'library rm', args: { kind: { value: 'McpServer' }, name: { value: server }, factory: { value: factory } } }],
      },
    ],
    factory,
  );

/**
 * Library servers a plugin's update takes off while factories still add them: each add taken off, then the update again.
 * @param plugin The plugin, as `<plugin>@<catalog>`.
 * @param adds Each server with a factory that adds it.
 */
export const usedServerFixes = (plugin: string, adds: readonly { readonly server: string; readonly factory: string }[]) =>
  served([
    {
      name: 'Take it off each factory',
      acts: adds.map(({ server, factory }) => ({
        command: 'library rm',
        args: { kind: { value: 'McpServer' }, name: { value: server }, factory: { value: factory } },
      })),
      ...again({ command: 'plugins update', args: { plugin: { value: plugin } } }),
    },
  ]);

/**
 * Servers steps name that their factory does not hold: each the library has added from it, any other recorded.
 * @param factory The factory's name, `default` among them.
 * @param servers Each server, and whether the library has one of its name.
 * @param call The start refused.
 */
export const unheldServerFixes = (
  factory: string,
  servers: readonly { readonly name: string; readonly library: boolean }[],
  call?: RefusedCall,
) =>
  served(
    servers.map(({ name, library }) =>
      library
        ? {
            name: `Add ${name} from the library`.slice(0, 60),
            acts: [{ command: 'library add', args: { kind: { value: 'McpServer' }, name: { value: name }, factory: { value: factory } } }],
            ...again(call),
          }
        : {
            name: `Record ${name}`.slice(0, 60),
            hint: `Write an McpServer named ${name} in a file, record it with nemia apply -f server.yaml -n ${factory}, then start again.`,
          },
    ),
    factory,
  );

/**
 * A tool nothing allows, in a repository its harness does not trust: the tool allowed, then the trust, which may be all that was missing.
 * @param factory The factory whose places are trusted; undefined for a run in none, whose person trusts the folder at its harness's prompt.
 * @param call The start refused.
 */
export const untrustedFixes = (factory: string | undefined, call?: RefusedCall) =>
  served(
    [
      { name: 'Allow the tool', hint: "Allow the tool in the step's file, or take it out of the step's tools." },
      ...(factory === undefined
        ? []
        : [
            {
              name: 'Trust the folder',
              acts: [{ command: 'factory trust', args: { factory: { value: factory } } }],
              ...again(call),
            },
          ]),
    ],
    factory,
  );

/**
 * Steps no agent fills: an agent hired into each.
 * @param factory The factory's name.
 * @param workflow The workflow's name.
 * @param steps The steps with no agent.
 */
export const unfilledFixes = (factory: string, workflow: string, steps: readonly string[]) =>
  served(
    [
      {
        name: steps.length === 1 ? 'Hire an agent' : 'Hire an agent into each step',
        hint: `Hire an agent in ${factory} into ${steps.map((step) => `${workflow}/${step}`).join(', ')}, then start again.`,
      },
    ],
    factory,
  );

/**
 * Keys of a factory's Secrets that have no value: each set by a person, whose value is read on stdin.
 * @param factory The factory whose Secrets they are.
 * @param keys The keys, each by its Secret's name and its own.
 */
export const awaitedKeyFixes = (factory: string, keys: readonly { readonly name: string; readonly key: string }[]) =>
  served(
    [
      {
        name: 'Set the value, on stdin',
        acts: keys.map(({ name, key }) => ({
          command: 'factory secret set' as const,
          args: { factory: { value: factory }, secret: { value: name }, key: { value: key } },
        })),
      },
    ],
    factory,
  );

/**
 * A file a card carries that is no longer kept: attached again, then the card started.
 * @param card The card's name.
 * @param factory The card's factory, undefined for none.
 */
export const goneFileFixes = (card: string, factory?: string) =>
  served(
    [
      {
        name: 'Attach the file again',
        acts: [{ command: 'inbox attach', args: { name: { value: card }, files: { open: 'file' } } }],
        ...again(cardStartCall(card)),
      },
    ],
    factory,
  );

/**
 * An uploaded file no longer kept: the same call, which uploads it anew.
 * @param call The start refused.
 */
export const goneUploadFixes = (call: RefusedCall) => served([{ name: 'Upload it again', ...again(call) }]);

/**
 * A gate at a step the workflow does not have: one of its steps in its place.
 * @param call The start refused.
 * @param gate The step given.
 * @param steps The steps a gate can be put at.
 */
export const gateFixes = (call: RefusedCall | undefined, gate: string, steps: readonly string[]) =>
  served([{ name: 'Pick a step', ...again(call, { gates: { choice: [...steps] } }, { gates: gate }) }]);

/**
 * A card's write that changes its place in the queue: the command that does.
 * @param card The card's name.
 * @param queued Whether the card is queued now, so what was meant is to take it out.
 * @param factory The card's factory, undefined for none.
 */
export const queueWriteFixes = (card: string, queued: boolean, factory?: string) =>
  served(
    [
      {
        name: queued ? 'Take it out of the queue' : 'Queue the card',
        acts: [{ command: 'inbox queue', args: { name: { value: card }, ...(queued ? { off: { value: true } } : {}) } }],
      },
    ],
    factory,
  );

/**
 * A card's write that names a repository: the factory, which names it for the workflow.
 * @param factory The card's factory, undefined for none.
 */
export const cardRepoFixes = (factory: string | undefined) =>
  served(
    [
      factory === undefined
        ? { name: 'Leave the repository out', hint: "Send the card's repo back as it was read, or leave it out." }
        : { name: "Name the workflow's repository", acts: [editFactory(factory)] },
    ],
    factory,
  );

/**
 * A run started from a card, sent on by its own id: the card sent on.
 * @param card The card's name.
 * @param workflow The workflow it was to be sent to, undefined for none.
 * @param factory The run's factory, undefined for none.
 */
export const resendCardFixes = (card: string, workflow: string | undefined, factory?: string) =>
  served(
    [
      {
        name: 'Send the card on',
        acts: [
          {
            command: 'inbox resend',
            args: { name: { value: card }, ...(workflow === undefined ? {} : { workflow: { value: workflow } }) },
          },
        ],
      },
    ],
    factory,
  );

/**
 * An approval of a step whose questions it leaves open: the questions read, then the approval made again with an answer to each.
 * @param run The run's id.
 * @param step The step that asks.
 * @param count How many questions it asks.
 * @param factory The run's factory, undefined for none.
 */
export const unansweredFixes = (run: string, step: string, count: number, factory?: string) =>
  served(
    [
      {
        name: count === 1 ? 'Answer the question' : 'Answer each question',
        acts: [{ command: 'decide', args: { runId: { value: run } } }],
        ...again(
          { command: 'approve', args: { runId: { value: run }, step: { value: step } } },
          { answer: { open: count === 1 ? '1=letter' : 'n=letter, once for each question' } },
        ),
      },
    ],
    factory,
  );

/**
 * A no to a file of a gate already approved: the approval taken back, which opens the gate again.
 * @param run The run's id.
 * @param step The gated step.
 * @param factory The run's factory, undefined for none.
 */
export const approvedFixes = (run: string, step: string, factory?: string) =>
  served(
    [
      {
        name: 'Take the approval back',
        acts: [{ command: 'approve', args: { runId: { value: run }, step: { value: step }, off: { value: true } } }],
      },
    ],
    factory,
  );

/**
 * A no to a file that is merged already: what is wrong with it, filed as new work.
 * @param factory The run's factory, undefined for none.
 */
export const lateNoFixes = (factory?: string) => served([fileACard], factory);

/**
 * An answer to a gate that does not wait for one: the run read, to see where it stands.
 * @param run The run's id.
 * @param factory The run's factory, undefined for none.
 */
export const notWaitingFixes = (run: string, factory?: string) =>
  served([{ name: 'See where the run stands', acts: [{ command: 'decide', args: { runId: { value: run } } }] }], factory);

/**
 * The ways out of a retry of a step that joins parts: the failed step of each part whose run takes a retry, tried again in its place.
 * @param parts The parts as the join last read them, `tried` the step a retry of the part's run takes.
 */
export const joinFixes = (
  parts: readonly { readonly part: string; readonly run: string; readonly tried?: string; readonly factory?: string }[],
) =>
  parts.flatMap(({ part, run, tried, factory }) =>
    tried === undefined
      ? []
      : served(
          [{ name: `Try part ${part} again`, acts: [{ command: 'retry', args: { runId: { value: run }, step: { value: tried } } }] }],
          factory,
        ),
  );

/**
 * The way out of a change of an object made on no version of it, or on one no longer served: read it as it is now.
 * @param resource The object's kind in the plural, as `nemia get` takes it.
 * @param name The object's name.
 * @param factory The factory it is in.
 */
export const readAgainFixes = (resource: string, name: string, factory: string) =>
  served(
    [
      {
        name: 'Read it as it is now',
        hint: `Read it with nemia get ${resource} ${name} -n ${factory}, and propose the change on what it holds, at the resourceVersion it says.`,
      },
    ],
    factory,
  );

/**
 * The ways out of a change of an object that is not there: make it, or name one that is.
 * @param resource The object's kind in the plural, as `nemia get` takes it.
 * @param factory The factory it was looked for in.
 */
export const notThereFixes = (resource: string, factory: string) =>
  served(
    [
      { name: 'Name one that is there', hint: `List them with nemia get ${resource} -n ${factory}.` },
      { name: 'Make it', hint: 'Propose it whole, with verb create.' },
    ],
    factory,
  );

/**
 * The ways out of a search of the definitions of a factory that holds none of its own: search where they are.
 * @param factory The factory's name.
 */
export const noDefinitionsFixes = (factory: string) =>
  served(
    [
      {
        name: 'Search its repository',
        acts: [{ command: 'repo search', args: { factory: { value: factory }, volume: { open: 'volume' }, pattern: { open: 'pattern' } } }],
      },
      { name: "Read your library's", hint: 'List them with nemia get workflows, nemia get agents and nemia get skills.' },
    ],
    factory,
  );

/**
 * The way out of a read of the log of a daemon that keeps none: start it where its output is kept.
 * @param file The file a daemon's output is found in on every system: the store's own.
 */
export const noLogFixes = (file: string) =>
  served([
    {
      name: 'Keep the log',
      hint: `On the daemon's machine, stop it and run nemia service install, which keeps what it prints; or start it with its output appended to ${file}.`,
    },
  ]);

/**
 * The ways out of what was thrown, none where it carries none.
 * @param thrown What was thrown or failed with, of any shape.
 */
export const remediesOf = (thrown: unknown) => {
  const details = (thrown as { details?: StatusDetails } | null | undefined)?.details;
  return details?.remedies ?? [];
};

/**
 * What was thrown in words alone, for a place that keeps or prints only text: its message, then each way out it carries under its name.
 * @param thrown What was thrown or failed with, of any shape.
 */
export const refusalWords = (thrown: unknown) =>
  [thrown instanceof Error ? thrown.message : String(thrown), ...fixLines(ACT_WORDS, remediesOf(thrown))].join('\n');

/**
 * What was thrown in one line, for a record that keeps why something was not started: `refusalWords`, its lines joined by ` / `.
 * @param thrown What was thrown or failed with, of any shape.
 */
export const refusalLine = (thrown: unknown) =>
  refusalWords(thrown)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' / ');

/**
 * The way out of a factory whose own days do not read: it follows the server's again.
 * @param factory The factory's name.
 */
export const followServerFixes = (factory: string) => {
  const server = { value: 'server' };
  return served([
    {
      name: 'Follow the server',
      acts: [{ command: 'retention', args: { factory: { value: factory }, succeeded: server, failed: server, transcripts: server } }],
    },
  ]);
};
