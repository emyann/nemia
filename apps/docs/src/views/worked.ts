/**
 * The views of the step the builtin skill `build-a-step` works out whole, read from the skill's own file at build, so a page shows what an
 * agent that follows the skill hands back: its closeout, its gate, and the closeout Nemia would draw with no view. What the survey found,
 * and what its gate reads of the budgets, are written here.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { OutputSchema, WrittenView } from 'ui/facts/writtenView';
import { parseAllDocuments } from 'yaml';
import type { Example } from './examples.ts';

/** The skill's worked example, from the repository's root. */
export const WORKED = 'packages/agent-orchestrator/skills/build-a-step/example.yaml';

/** What the survey signs off with. */
const SURVEYED = {
  report: 'The roof **leaks** over the loft, and the damp has reached the hall. The cellar was locked, so nothing is said of it.',
  rooms: [
    { room: 'Loft', state: 'unsafe', work: 'Mend the roof and change two beams', hours: 14 },
    { room: 'Hall', state: 'worn', work: 'Dry the north wall and paint it', hours: 6 },
    { room: 'Kitchen', state: 'broken', work: 'Change the window', hours: 3 },
  ],
  budgets: [{ step: 'repair', usd: 3, why: 'Three rooms of work to put in order.' }],
};

const MADE: NonNullable<Example['made']> = {
  budgets: {
    from: 'proposed',
    steps: [
      {
        step: 'repair',
        usd: 3,
        said: '$3.00',
        why: 'Three rooms of work to put in order.',
        workflow: 5,
        above: false,
        measured: null,
        spent: 0,
      },
    ],
    said: 'spent $0.80 so far; at most $3.80 under these caps',
    spent: { usd: 0.8, said: '$0.80' },
    rest: { usd: 0, uncapped: [] },
  },
};

/** The part of an agent's object its views are read from: each a file, with its text. */
type Agent = { kind?: string; spec?: Partial<Record<'output' | 'view' | 'gateView', { text: string }>> };

/**
 * The worked step's views: `survey`, its closeout as its author laid it out, `surveyGate`, its gate, and `surveyDefault`, its closeout with
 * no view. Throws, naming the file, where it holds no agent with a schema and both views.
 * @param root The repository's root.
 */
export const workedOf = (root: string) => {
  const spec = parseAllDocuments(fs.readFileSync(path.join(root, WORKED), 'utf8'))
    .map((document) => document.toJS() as Agent)
    .find((object) => object.kind === 'Agent')?.spec;
  if (!spec?.output || !spec.view || !spec.gateView)
    throw new Error(`${WORKED} holds no Agent with an output, a view and a gateView: give it all three, or draw another example`, {
      cause: { file: WORKED },
    });
  const schema = JSON.parse(spec.output.text) as OutputSchema;
  const step = { step: 'survey', schema, output: SURVEYED, made: MADE };
  return {
    survey: { ...step, draws: 'reads', view: JSON.parse(spec.view.text) as WrittenView },
    surveyGate: { ...step, draws: 'gate', gate: true, view: JSON.parse(spec.gateView.text) as WrittenView },
    surveyDefault: { ...step, draws: 'moves', view: null },
  } satisfies Record<string, Example>;
};
