/**
 * The Workflow door's contract (`WorkflowDoor`, `src/workflows/workflows.store.ts`), as walks (`door-walks.ts`): every method's rows, run
 * on the files by `src/workflows/workflows.store.test.ts` and on the memory stand-in by `src/workflows/memory.store.test.ts`. A workflow
 * written is listed, there at a version and read back as its steps, written again at its version, and removed and gone; and the write
 * check: a step name that is no file's, an `after:` naming no step, steps waiting on each other, a write over a folder with no version or
 * at one it moved on from, and one given a version where nothing is, are each refused with nothing written; a removal something still
 * needs is refused, the folder kept.
 *
 * A step naming an agent is resolved against the agents the side's Agent door holds (`agentsOn`): each side gives its Workflow door the
 * Agent and Skill doors of the same layer (`defs`), and a walk writes the agent through that door.
 *
 * Each walk is on a side of its own: a fresh store, or a fresh stand-in. A former spelling a folder's files still hold is the files'
 * alone, since the stand-in renders every file today: `workflows.store.test.ts` reads its hint.
 */
import assert from 'node:assert/strict';
import type { DoorSide, DoorWalk } from './door-walks.ts';
import { act, done, refusal } from './door-walks.ts';
import { anAgent, causesOf, viewSized } from './agent-walks.ts';
import { VIEW_MOST } from '../src/view/index.ts';
import { renderStep } from '../src/workflow.ts';
import type { WorkflowDefs, WorkflowDoorShape, WorkflowDraft } from '../src/workflows/workflows.store.ts';
import type { AgentDoorShape } from '../src/agents/agent-door.store.ts';
import { AgentName } from '../src/agents/agents.model.ts';
import { WorkflowDir } from '../src/folder/folder.model.ts';
import type { StepDraft } from '../src/workflow/index.ts';

type Walk = DoorWalk<WorkflowDoorShape>;
type Side = DoorSide<WorkflowDoorShape>;

/** A side of the Workflow door with the Agent and Skill doors its door finds a workflow's agents and skills through. */
export type WorkflowSide = Side & { readonly defs: WorkflowDefs };

/** The Agent door a side's Workflow door reads agents through: what a walk writes an agent with. */
const agentsOn = (side: Side) => {
  const { defs } = side as Partial<WorkflowSide>;
  assert.ok(defs, `the ${side.layer} side gives its Workflow door no Agent door: give the side its defs`);
  return defs.agents satisfies AgentDoorShape;
};

/** `scribe` written on a side as an agent of yours, through the Agent door its Workflow door reads through. */
const scribeOn = (side: Side) => {
  done(agentsOn(side).agents.write(AgentName.read('scribe'), anAgent(), undefined, { dir: `${side.root}/workflows/agents` }));
};

/** A workflow of one step, `build`, naming the agent `scribe`. */
const scribed = () => aWorkflow([{ ...aStep('build'), agent: 'scribe' }]) satisfies WorkflowDraft;

/** The strict schema of one required string field, `field`, as a step's `output:` file holds it. */
export const schemaOf = (field: string) =>
  `${JSON.stringify({ type: 'object', properties: { [field]: { type: 'string' } }, required: [field], additionalProperties: false })}\n`;

/** A workflow of one step, `build`, whose `output:` names the schema it carries beside a script, `check.ts`. */
/** The page the drafts of these walks write unless they say none: one line of description. */
const PAGE = '---\ndescription: A test workflow.\n---\n';

export const carried = (field = 'pages') =>
  ({
    page: PAGE,
    steps: [{ ...aStep('build'), output: { file: 'build.schema.json' } }],
    files: [
      { path: 'build.schema.json', text: schemaOf(field) },
      { path: 'check.ts', text: 'process.exit(0);\n' },
    ],
  }) satisfies WorkflowDraft;

/** `carried()` carrying `file` besides: what a refusal of that one file is proven on, the rest of the draft writing. */
const withFile = (file: { path: string; text: string }) => {
  const draft = carried();
  return { ...draft, files: [...(draft.files ?? []), file] } satisfies WorkflowDraft;
};

/** `carried()` with a view `size` characters long beside it, which its step's `key` names, as `as`, where one is given. */
const withView = (size: number, key?: 'view' | 'gateView', as = 'big.json') => {
  const draft = withFile({ path: 'big.json', text: viewSized('pages', size) });
  return { ...draft, steps: draft.steps.map((step) => ({ ...step, ...(key !== undefined && { [key]: as }) })) };
};

/** `draft` with its one step sent as its file's text. */
const asText = (draft: ReturnType<typeof withView>) => ({
  ...draft,
  steps: draft.steps.map((step) => ({ name: step.name, text: renderStep(step) })),
});

/** A picture's bytes as a carried text: a NUL among them, so it is no text (`textIn`), built from its code. */
const PICTURE = `${String.fromCharCode(0x89)}PNG${String.fromCharCode(0)}${String.fromCharCode(1)}`;

/**
 * `dev` written carrying two scripts, `a.ts` and `b.ts`, and a picture, `logo.png`, then written again at its version carrying `a.ts`
 * alone, changed, `whole` as given: what the second write did.
 */
const wholeWrite = (side: Side, whole: boolean) => {
  const steps = [aStep('build')];
  const version = written(side, 'dev', {
    page: PAGE,
    steps,
    files: [
      { path: 'a.ts', text: 'export const a = 1;\n' },
      { path: 'b.ts', text: 'export const b = 1;\n' },
      { path: 'logo.png', text: PICTURE },
    ],
  });
  const draft: WorkflowDraft = { steps, files: [{ path: 'a.ts', text: 'export const a = 2;\n' }], ...(whole && { whole }) };
  const { written: files, kept, removed } = done(side.door.workflows.write(yoursOn(side, 'dev'), draft, version));
  return { written: files, kept, removed };
};

/** Of a step read or written, what a walk compares of its agent: its name, and the model it gives the step. */
const agentOf = (steps: readonly { name: string; agent?: { name: string }; model?: string }[]) =>
  steps.map((s) => [s.name, s.agent?.name, s.model]);

/** A step drafted as the builder sends one: its name, the steps it waits on, and its words. */
export const aStep = (name: string, after: string[] = []) =>
  ({ name, kind: 'step' as const, after, place: 'git', body: `Do ${name}.` }) satisfies StepDraft;

/** A workflow drafted as the builder sends one: `plan`, then `build` waiting on it, unless other steps are given. */
export const aWorkflow = (steps: StepDraft[] = [aStep('plan'), aStep('build', ['plan'])], page: string | null = PAGE) =>
  ({
    steps,
    ...(page !== null && { page }),
  }) satisfies WorkflowDraft;

/** The folder of yours `name` on a side: `<root>/workflows/<name>`. */
export const yoursOn = ({ root }: Side, name: string) => WorkflowDir.read(`${root}/workflows/${name}`) satisfies WorkflowDir;

/** `name` written on a side as a new workflow, at the version it is at after. */
const written = (side: Side, name: string, draft: WorkflowDraft = aWorkflow()) =>
  done(side.door.workflows.write(yoursOn(side, name), draft)).version;

/** What a refused write leaves: still nothing there. */
const refusedWrite = (side: Side, draft: WorkflowDraft) => ({
  write: act(side.door.workflows.write(yoursOn(side, 'dev'), draft)),
  there: done(side.door.workflows.there(yoursOn(side, 'dev'))).kind,
});

export const WORKFLOW_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'workflows.list': [
    { name: 'none in an empty store', walk: (side) => done(side.door.workflows.list(`${side.root}/workflows`)), says: [] },
    {
      name: 'each written, by name, sorted',
      walk: (side) => {
        written(side, 'zeta');
        written(side, 'alpha');
        return done(side.door.workflows.list(`${side.root}/workflows`));
      },
      says: ['alpha', 'zeta'],
    },
    {
      name: 'REFUSED: a holder that is no whole path is Invalid',
      walk: (side) => act(side.door.workflows.list('workflows')),
      says: { refused: 'Invalid' },
    },
  ],
  'workflows.read': [
    {
      name: 'REFUSED: no folder is Invalid',
      walk: (side) => act(side.door.workflows.read(yoursOn(side, 'dev'))),
      says: { refused: 'Invalid' },
    },
    {
      name: 'its steps, in the order they run',
      walk: (side) => {
        written(side, 'dev');
        return done(side.door.workflows.read(yoursOn(side, 'dev'))).map((s) => [s.name, s.after, s.body]);
      },
      says: [
        ['plan', [], 'Do plan.'],
        ['build', ['plan'], 'Do build.'],
      ],
    },
    {
      name: "a step naming an agent the side's Agent door holds, resolved with its keys",
      walk: (side) => {
        scribeOn(side);
        written(side, 'dev', scribed());
        return agentOf(done(side.door.workflows.read(yoursOn(side, 'dev'))));
      },
      says: [['build', 'scribe', 'sonnet']],
    },
    {
      name: 'REFUSED: a folder that is no workflow’s id is Invalid',
      walk: (side) => act(side.door.workflows.read(WorkflowDir.read(`${side.root}/workflows/../dev`))),
      says: { refused: 'Invalid' },
    },
  ],
  'workflows.there': [
    { name: 'nothing before it is written', walk: (side) => done(side.door.workflows.there(yoursOn(side, 'dev'))), says: { kind: 'none' } },
    {
      name: 'a folder at the version its write answered',
      walk: (side) => {
        const version = written(side, 'dev');
        const there = done(side.door.workflows.there(yoursOn(side, 'dev')));
        return there.kind === 'folder' && there.version === version;
      },
      says: true,
    },
  ],
  'workflows.write': [
    {
      name: 'a new workflow: every file written',
      walk: (side) => {
        const { dir, written, kept, removed } = done(
          side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow(undefined, '---\ndescription: Dev.\n---\n# Dev\n')),
        );
        return { dir, written, kept, removed };
      },
      says: { dir: '<root>/workflows/dev', written: ['WORKFLOW.md', 'build.md', 'plan.md'], kept: [], removed: [] },
    },
    {
      name: 'written again at its version: a step unchanged kept, a step gone removed',
      walk: (side) => {
        const version = written(side, 'dev');
        const {
          written: files,
          kept,
          removed,
        } = done(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow([aStep('plan')]), version));
        return { written: files, kept, removed };
      },
      says: { written: [], kept: ['WORKFLOW.md', 'plan.md'], removed: ['build.md'] },
    },
    {
      name: "a draft carrying a script and the schema its step's output names: both written, the step's output read from the draft's",
      walk: (side) => {
        const { written: files, steps } = done(side.door.workflows.write(yoursOn(side, 'dev'), carried()));
        return { written: files, fields: steps.map((s) => s.output?.schema.required) };
      },
      says: { written: ['WORKFLOW.md', 'build.md', 'build.schema.json', 'check.ts'], fields: [['pages']] },
    },
    {
      name: 'a whole draft: a text file of the folder it does not carry removed and listed, a non-text one and markdown left',
      walk: (side) => wholeWrite(side, true),
      says: { written: ['a.ts'], kept: ['build.md'], removed: ['b.ts'] },
    },
    {
      name: 'the same draft not whole: no file it does not carry removed',
      walk: (side) => wholeWrite(side, false),
      says: { written: ['a.ts'], kept: ['build.md'], removed: [] },
    },
    {
      name: "a step naming an agent the side's Agent door holds: written, and answered resolved with its keys",
      walk: (side) => {
        scribeOn(side);
        const { written: files, steps } = done(side.door.workflows.write(yoursOn(side, 'dev'), scribed()));
        return { written: files, steps: agentOf(steps) };
      },
      says: { written: ['WORKFLOW.md', 'build.md'], steps: [['build', 'scribe', 'sonnet']] },
    },
    {
      name: 'REFUSED: a carried file that is markdown, which the folder reads as a step or its page, is Invalid, nothing written',
      walk: (side) => refusedWrite(side, withFile({ path: 'notes.md', text: '# Notes\n' })),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
    {
      name: 'REFUSED: a carried file named by a path rather than a name in the folder is Invalid, nothing written',
      walk: (side) => refusedWrite(side, withFile({ path: 'sub/check.ts', text: 'process.exit(0);\n' })),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
    {
      name: "REFUSED: a carried view one character past the size a save takes is Invalid on its step's key, as keys or as text, dry or not",
      walk: (side) =>
        (['view', 'gateView'] as const).flatMap((key) =>
          [withView(VIEW_MOST + 1, key, './big.json'), asText(withView(VIEW_MOST + 1, key))].flatMap((draft) =>
            [true, false].map((dryRun) => ({
              ...causesOf(refusal(side.door.workflows.write(yoursOn(side, 'dev'), { ...draft, dryRun }))),
              there: done(side.door.workflows.there(yoursOn(side, 'dev'))).kind,
            })),
          ),
        ),
      says: ['view', 'gateView'].flatMap((key) =>
        Array.from({ length: 4 }, () => ({ refused: 'Invalid', causes: [['FieldValueInvalid', `steps[build].${key}`]], there: 'none' })),
      ),
    },
    {
      name: 'REFUSED: one view past the size that two steps name is said once, on the first',
      walk: (side) => {
        const draft = withView(VIEW_MOST + 1, 'view');
        const steps = draft.steps.flatMap((step) => [step, { ...step, name: 'again' }]);
        return causesOf(refusal(side.door.workflows.write(yoursOn(side, 'dev'), { ...draft, steps })));
      },
      says: { refused: 'Invalid', causes: [['FieldValueInvalid', 'steps[build].view']] },
    },
    {
      name: 'a carried view at the size a save takes, and a file past it that no step names as a view: written',
      walk: (side) => [written(side, 'dev', withView(VIEW_MOST, 'view')) !== '', written(side, 'other', withView(VIEW_MOST + 1)) !== ''],
      says: [true, true],
    },
    {
      name: 'a view past the size a save takes, held already: sent again unchanged it blocks no save, and changed it is refused',
      walk: (side) => {
        const version = written(side, 'dev', withView(VIEW_MOST + 1));
        const named = withView(VIEW_MOST + 1, 'view');
        const laid = named.files.map((file) =>
          file.path === 'big.json' ? { ...file, text: JSON.stringify(JSON.parse(file.text)) } : file,
        );
        const { version: next } = done(side.door.workflows.write(yoursOn(side, 'dev'), named, version));
        const { version: last } = done(side.door.workflows.write(yoursOn(side, 'dev'), { ...named, files: laid }, next));
        return act(side.door.workflows.write(yoursOn(side, 'dev'), withView(VIEW_MOST + 2, 'view'), last));
      },
      says: { refused: 'Invalid' },
    },
    {
      name: "a step with no words of its own, written with its factory's hire: written, and answered as the agent hired",
      walk: (side) => {
        scribeOn(side);
        const hired = { factory: 'shop', workflow: 'dev', agents: { build: 'scribe' } };
        const draft = aWorkflow([{ ...aStep('build'), body: '' }]);
        const { written: files, steps } = done(side.door.workflows.write(yoursOn(side, 'dev'), draft, undefined, undefined, hired));
        return { written: files, steps: agentOf(steps) };
      },
      says: { written: ['WORKFLOW.md', 'build.md'], steps: [['build', 'scribe', 'sonnet']] },
    },
    {
      name: 'REFUSED: a step naming an agent no door holds is Invalid, nothing written',
      walk: (side) => refusedWrite(side, scribed()),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
    {
      name: 'REFUSED: over a folder with no version is AlreadyExists, the folder as it was',
      walk: (side) => {
        written(side, 'dev');
        return {
          write: refusal(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow([aStep('plan')]))),
          steps: done(side.door.workflows.read(yoursOn(side, 'dev'))).length,
        };
      },
      says: { write: { refused: 'AlreadyExists', details: { kind: 'Workflow', name: 'dev' } }, steps: 2 },
    },
    {
      name: 'REFUSED: at a version it moved on from is a Conflict',
      walk: (side) => {
        const version = written(side, 'dev');
        done(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow([aStep('plan')]), version));
        return refusal(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow(), version));
      },
      says: { refused: 'Conflict', details: { kind: 'Workflow', name: 'dev' } },
    },
    {
      name: 'REFUSED: given a version where nothing is, NotFound',
      walk: (side) => act(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow(), 'v1')),
      says: { refused: 'NotFound' },
    },
    {
      name: 'REFUSED: a step name that is no file’s is Invalid, nothing written',
      walk: (side) => refusedWrite(side, aWorkflow([aStep('a/b')])),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
    {
      name: 'REFUSED: an after naming no step is Invalid, nothing written',
      walk: (side) => refusedWrite(side, aWorkflow([aStep('build', ['plan'])])),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
    {
      name: 'REFUSED: steps waiting on each other are Invalid, nothing written',
      walk: (side) => refusedWrite(side, aWorkflow([aStep('plan', ['build']), aStep('build', ['plan'])])),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
    {
      name: 'REFUSED: no step is Invalid, nothing written',
      walk: (side) => refusedWrite(side, aWorkflow([])),
      says: { write: { refused: 'Invalid' }, there: 'none' },
    },
  ],
  'workflows.remove': [
    {
      name: 'removed at its version, every file named, and gone',
      walk: (side) => {
        const version = written(side, 'dev', aWorkflow(undefined, '---\ndescription: Dev.\n---\n# Dev\n'));
        const { dir, removed } = done(side.door.workflows.remove(yoursOn(side, 'dev'), version, []));
        return { dir, removed, there: done(side.door.workflows.there(yoursOn(side, 'dev'))).kind };
      },
      says: { dir: '<root>/workflows/dev', removed: ['WORKFLOW.md', 'build.md', 'plan.md'], there: 'none' },
    },
    {
      name: 'REFUSED: with no version is Invalid, at one it moved on from a Conflict',
      walk: (side) => {
        written(side, 'dev');
        return [
          act(side.door.workflows.remove(yoursOn(side, 'dev'), undefined, [])),
          act(side.door.workflows.remove(yoursOn(side, 'dev'), 'v0', [])),
        ];
      },
      says: [{ refused: 'Invalid' }, { refused: 'Conflict' }],
    },
    {
      name: 'REFUSED: still needed is a Conflict, the folder kept',
      walk: (side) => {
        const version = written(side, 'dev');
        return {
          remove: refusal(side.door.workflows.remove(yoursOn(side, 'dev'), version, ['run r-1 reads its steps from it.'])),
          there: done(side.door.workflows.there(yoursOn(side, 'dev'))).kind,
        };
      },
      says: {
        remove: { refused: 'Conflict', details: { kind: 'Workflow', name: 'dev', users: ['run r-1 reads its steps from it.'] } },
        there: 'folder',
      },
    },
    {
      name: 'REFUSED: not there is NotFound',
      walk: (side) => refusal(side.door.workflows.remove(yoursOn(side, 'dev'), undefined, [])),
      says: { refused: 'NotFound', details: { kind: 'Workflow', name: 'dev', causes: [{ reason: 'FieldValueNotFound', field: 'name' }] } },
    },
  ],
  'workflows.hints': [
    {
      name: 'none for a folder written today',
      walk: (side) => {
        written(side, 'dev');
        return done(side.door.workflows.hints(yoursOn(side, 'dev')));
      },
      says: [],
    },
  ],
};
