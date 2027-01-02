/**
 * What a start refuses before anything is written, as it is thrown: each refusal with its cause and its ways out (`fixes.ts`), so
 * `start.verb.ts` says only when. Pure.
 */
import type { StepSpec } from '../step/step.ts';
import type { Run } from '../record/record.ts';
import { cardNodeRefusal } from '../inbox/index.ts';
import { type Factory, unattachedRefusal, unfilledRefusal, unfilledSteps } from '../factory/factory.ts';
import {
  cardlessFixes,
  gateFixes,
  goneFileFixes,
  noRunFixes,
  type RefusedCall,
  rulesFixes,
  unfilledFixes,
  unheldServerFixes,
  unofferedFixes,
  untrustedFixes,
} from '../fixes/index.ts';
import { type NamedServer, unheldWords } from '../factory/servers/index.ts';
import { isJoin } from '../joined/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import type { afterRefusal } from '../wait/wait.ts';
import type { InputFile } from './inputs.ts';

/** What a start is told of the card it is from and its factory. */
type StartedFrom = { readonly from?: Pick<NonNullable<Run['from']>, 'inbox'> | undefined; readonly factory?: string | undefined };

/** Said last of what refuses a start. */
const NOT_STARTED = 'Nothing was started.';

/**
 * A start refused for one key of its request, with no way out but its words.
 * @param message Why.
 * @param field The key of the request it is about.
 */
export const refusedAt = (message: string, field: string) =>
  new Invalid({ message, details: { causes: [{ reason: 'FieldValueInvalid', field }] } });

/**
 * A workflow its factory does not offer, or undefined where it does.
 * @param factory The factory the run is started in.
 * @param workflow The workflow's name.
 * @param call The start refused.
 */
export const workflowRefused = (factory: Factory, workflow: string, call: RefusedCall | undefined) => {
  const unattached = unattachedRefusal(factory, workflow);
  return unattached === undefined
    ? undefined
    : new Invalid({
        message: `${unattached} ${NOT_STARTED}`,
        details: {
          kind: 'Factory',
          name: factory.name,
          causes: [{ reason: 'Unoffered', field: 'payload.workflow' }],
          remedies: unofferedFixes(factory, call),
        },
      });
};

/**
 * A factory whose rules do not read.
 * @param factory The factory's name.
 * @param error Why they do not.
 * @param call The start refused.
 */
export const rulesRefused = (factory: string, error: string, call: RefusedCall | undefined) =>
  new Invalid({
    message: `${error} ${NOT_STARTED}`,
    details: {
      kind: 'Factory',
      name: factory,
      causes: [{ reason: 'FieldValueInvalid', field: 'rules' }],
      remedies: rulesFixes(factory, call),
    },
  });

/**
 * The first node, a workflow node or a card node, whose workflow the factory does not offer, or undefined.
 * @param factory The factory the run is started in.
 * @param workflow The name of the workflow the nodes are of.
 * @param steps Its steps.
 */
export const nodeRefused = (factory: Factory, workflow: string, steps: readonly StepSpec[]) => {
  for (const node of steps) {
    const unoffered = node.workflow === undefined ? undefined : unattachedRefusal(factory, node.workflow);
    if (unoffered !== undefined)
      return new Invalid({
        message: `The node ${node.name} ${node.kind === 'card' ? 'files cards for' : 'starts a run of'} another workflow. ${unoffered} ${NOT_STARTED}`,
        details: {
          kind: 'Workflow',
          name: workflow,
          causes: [{ reason: 'Unoffered', field: `steps[${node.name}]` }],
          remedies: unofferedFixes(factory),
        },
      });
  }
  return undefined;
};

/**
 * The steps left with no agent, or undefined where each has one.
 * @param factory The factory's name.
 * @param workflow The workflow's name.
 * @param steps The workflow's steps.
 */
export const unfilledRefused = (factory: string, workflow: string, steps: readonly StepSpec[]) => {
  const unfilled = unfilledRefusal(steps, factory, workflow);
  return unfilled === undefined
    ? undefined
    : new Invalid({
        message: `${unfilled} ${NOT_STARTED}`,
        details: {
          kind: 'Factory',
          name: factory,
          causes: [{ reason: 'Unfilled' }],
          remedies: unfilledFixes(factory, workflow, unfilledSteps(steps)),
        },
      });
};

/**
 * Steps that name MCP servers their factory does not hold, or undefined where it holds each.
 * @param factory The factory's name, `default` among them.
 * @param workflow The workflow's name.
 * @param missing Each step and the server it names that the factory has not.
 * @param inLibrary Whether the library has a server of a name.
 * @param call The start refused.
 */
export const unheldRefused = (
  factory: string,
  workflow: string,
  missing: readonly NamedServer[],
  inLibrary: (server: string) => boolean,
  call: RefusedCall | undefined,
) =>
  missing.length === 0
    ? undefined
    : new Invalid({
        message: `${unheldWords(factory, missing)} ${NOT_STARTED}`,
        details: {
          kind: 'Workflow',
          name: workflow,
          causes: missing.map(({ step }) => ({ reason: 'FieldValueNotFound', field: `steps[${step}].mcp` })),
          remedies: unheldServerFixes(
            factory,
            [...new Set(missing.map(({ server }) => server))].map((name) => ({ name, library: inLibrary(name) })),
            call,
          ),
        },
      });

/**
 * The ways out of a tool nothing allows, where the harness has no trust of the repository; none where it has, the words saying the fix.
 * @param trust The trust not given, undefined where it is.
 * @param call The start refused.
 */
export const trustRemedies = (trust: { readonly factory: string | undefined } | undefined, call: RefusedCall | undefined) =>
  trust === undefined ? {} : { remedies: untrustedFixes(trust.factory, call) };

/**
 * An `--after` refused, as the run it is about: `Invalid`, as a start's refusals are, whether the run is not there, is named twice or
 * was called off.
 * @param refused What `afterRefusal` found: the cause, the run it is about, and the words.
 * @param call The start refused, undefined where nobody made it.
 */
export const afterRefused = (refused: NonNullable<ReturnType<typeof afterRefusal>>, call: RefusedCall | undefined) =>
  new Invalid({
    message: refused.message,
    details: {
      kind: 'Run',
      name: refused.run,
      causes: [{ reason: refused.cause, field: 'payload.after' }],
      ...(refused.cause === 'FieldValueNotFound' ? { remedies: noRunFixes(call, 'after', refused.run) } : {}),
    },
  });

/**
 * Why a run started from no card is refused a workflow with a send-back node (a card node with no `forEach:`): the node sends the
 * run's own card
 * back, and there is none.
 * @param steps The workflow's steps.
 * @param card The card the run is started from, or null for none.
 */
export const cardlessRefusal = (steps: readonly Pick<StepSpec, 'name' | 'kind' | 'forEach'>[], card: string | null) => {
  const node = cardNodeRefusal(steps, card);
  return node === null
    ? undefined
    : `the node ${node} sends the run's own card back to the inbox, and this run has no card. ${NOT_STARTED}`;
};

/** The ways out of a gate at a step the workflow does not have, or of a node that needs a card; none for another refusal. */
const gateRemedies = (gates: readonly string[], steps: readonly StepSpec[], card: string | null, call: RefusedCall | undefined) => {
  const unknown = gates.find((gate) => !steps.some((step) => step.name === gate));
  const at = steps.filter((step) => !isJoin(step)).map((step) => step.name);
  if (unknown !== undefined) return { remedies: gateFixes(call, unknown, at) };
  return cardNodeRefusal(steps, card) === null ? {} : { remedies: cardlessFixes() };
};

/** The ways out of a card's file no longer kept, where that is the first input refused; none for another refusal of an input. */
const goneRemedies = (opts: StartedFrom, inputs: readonly InputFile[]) => {
  const first = inputs.find((input) => input.kind !== 'file');
  const card = opts.from?.inbox;
  return card === undefined || first?.name === undefined || first.kind !== 'missing' ? {} : { remedies: goneFileFixes(card, opts.factory) };
};

/**
 * A gate the start is refused for, or a workflow that cannot be started by hand.
 * @param message Why.
 * @param opts The start: the steps it was to be gated at, and the card it is from.
 * @param steps The workflow's steps.
 * @param call The start refused.
 */
export const gatesRefused = (
  message: string,
  opts: StartedFrom & { readonly gates?: readonly string[] },
  steps: readonly StepSpec[],
  call: RefusedCall | undefined,
) =>
  new Invalid({
    message,
    details: {
      causes: [{ reason: 'FieldValueInvalid', field: 'payload.gates' }],
      ...gateRemedies(opts.gates ?? [], steps, opts.from?.inbox ?? null, call),
    },
  });

/**
 * An input the start does not copy.
 * @param message Why.
 * @param opts What the start is told of the card it is from and its factory.
 * @param inputs Each input as found on disk.
 */
export const inputsRefused = (message: string, opts: StartedFrom, inputs: readonly InputFile[]) =>
  new Invalid({
    message,
    details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.inputs' }], ...goneRemedies(opts, inputs) },
  });
