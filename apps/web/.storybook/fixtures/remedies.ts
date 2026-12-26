/**
 * What blocks a step and the fixes offered of it (`Blocker`), for the stories that draw one: each act served as the api serves it
 * (`actServed`), so a command renamed fails here first; and the handler that says what the caller may do of them.
 */
import { http, HttpResponse } from 'msw';
import { ACT_WORDS, actServed, refusalRemedies, type RefusalFix, type Act, type Blocker, type SelfSubjectAccessReviewSpec } from 'objects';

/** The namespace every fix here acts in. */
export const NAMESPACE = 'acme';

/** The run every fix here is of, and its stopped step. */
export const STOPPED = { run: 'add-the-search-4f2a', step: 'publish' } as const;

/** `act` as the api serves it. */
const served = (act: Act) => {
  const one = actServed(ACT_WORDS, act, NAMESPACE);
  if (one === null) throw new Error(`no command serves ${act.command}`);
  return one;
};

/**
 * The ways out of a refusal as the api serves them, for the stories that draw one.
 * @param fixes The ways out, their commands and the refused call not yet served.
 */
export const waysOut = (fixes: readonly RefusalFix[]) => [...(refusalRemedies(ACT_WORDS, fixes, NAMESPACE) ?? [])];

/**
 * The way out that picks another workflow for a refused start.
 * @param choice The workflows to pick from.
 */
export const pickWorkflow = (choice: readonly string[]) =>
  ({ name: 'Pick a workflow', again: { command: 'start', args: { workflows: { choice: [...choice] } } } }) satisfies RefusalFix;

const at = { runId: { value: STOPPED.run } };
const step = { step: { value: STOPPED.step } };

/** The run's label set, to one of the values that would let it through. */
const LABEL = served({ command: 'label', args: { resource: { value: `runs/${STOPPED.run}` }, labels: { choice: ['work=feature', 'work=fix', 'work=docs'] } } });

/** The step's check run again. */
const RECHECK = served({ command: 'retry', args: { ...at, ...step, mode: { value: 'recheck' } } });

/** The step tried again past its budget, by an amount to give. */
const RAISE = served({ command: 'retry', args: { ...at, ...step, budget: { open: 'amount' } } });

/** The run called off, which cannot be undone. */
const CANCEL = served({ command: 'cancel', args: { ...at } });

/** What stops the step, with `remedies` offered now. */
const blockedBy = (message: string, remedies: Blocker['remedies']) =>
  ({ reason: 'CheckFailed', message, remedies, pressable: true }) satisfies Blocker as Blocker;

/** One fix, a choice then its check again. */
export const CHOICE = blockedBy('This run has no label that says what kind of work it is.', [
  { name: 'Set the label and check again', acts: [LABEL, RECHECK] },
]);

/** The same, once the step has moved on. */
export const EARLIER = { ...CHOICE, pressable: false } satisfies Blocker as Blocker;

/** Several fixes. */
export const SEVERAL = blockedBy('The pull request of this branch was closed.', [
  { name: 'Check again', acts: [RECHECK] },
  { name: 'Set the label and check again', acts: [LABEL, RECHECK] },
]);

/** A fix that asks an amount. */
export const OPEN = blockedBy('The step is over its budget: $4.25 of $3.', [{ name: 'Raise the budget and try again', acts: [RAISE] }]);

/** A fix that is words and a link, beside one to press. */
export const HINT = blockedBy('The machine ran out of disk.', [
  { name: 'Free some disk', hint: 'Remove what old builds left, then check again.', link: 'https://example.com/disk' },
  { name: 'Check again', acts: [RECHECK] },
]);

/** A fix that cannot be undone. */
export const FOR_GOOD = blockedBy('This run repeats one that is done.', [{ name: 'Cancel the run', acts: [CANCEL] }]);

/** What was asked of what the caller may do, each ask's calls in order. */
export const reviewed: SelfSubjectAccessReviewSpec[] = [];

/**
 * Answers what the caller may do: every call, but those of `verbs`, which the role `operator` would allow.
 * @param verbs The verbs the caller holds no role for.
 */
export const mayAll = (verbs: readonly string[] = []) =>
  http.post('/api/selfsubjectaccessreviews', async ({ request }) => {
    const { spec } = (await request.json()) as { spec: SelfSubjectAccessReviewSpec };
    reviewed.push(spec);
    const decisions = spec.resourceAttributes.map(({ verb }) =>
      verbs.includes(verb)
        ? { allowed: false, reason: 'NoRole', roles: [{ kind: 'Role', name: 'operator' }], incomplete: false }
        : { allowed: true, reason: 'RoleGrants', roles: [], incomplete: false },
    );
    const userInfo = { username: 'ann', groups: ['system:authenticated'] };
    return HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'SelfSubjectAccessReview', spec, status: { userInfo, decisions } });
  });
