import { QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import type { WorkflowStepPage as StepRead } from 'objects';
import { agentQuery } from '@/lib/api/agents';
import { storeQuery } from '@/lib/api/store';
import { stepQuery, workflowQuery } from '@/lib/api/workflows';
import { yourStore } from './agents';
import { BUILD } from './workflows';
import { SIGNED_OFF } from './files';
import { reviewer } from './reviewer';
import { FACTORY, seeded } from './proposals';
import { scales } from '../scales';

/** The rules of one verdict for a tool: `count` of them, each scoped by a word and a number. */
const scoped = (verdict: 'allow' | 'deny', tool: string, word: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    rule: `${tool}(${word} ${i} *)`,
    verdict,
    tool,
    kind: 'scoped' as const,
    scope: `${word} ${i} *`,
  }));

/** A tool allowed or denied whole. */
const whole = (verdict: 'allow' | 'deny', tool: string) => ({ rule: tool, verdict, tool, kind: 'whole' as const, scope: null });

/** The step's own fence: five rules allowed, fifty-eight denied, over Bash, WebFetch and the whole tools. */
const OWN_RULES = [
  whole('allow', 'Read'),
  whole('allow', 'Grep'),
  whole('allow', 'Glob'),
  ...scoped('allow', 'Bash', 'git log', 2),
  ...scoped('deny', 'Bash', 'git push', 40),
  ...scoped('deny', 'WebFetch', 'domain:example', 15),
  whole('deny', 'Agent'),
  whole('deny', 'NotebookEdit'),
  whole('deny', 'Write'),
];

/** The agent's own fence: forty-five rules denied. */
const AGENT_RULES = scoped('deny', 'Bash', 'git commit', 45);

/** The step `review` of the workflow `build`, read in the stories' factory: the api's answer, as its read decodes it. */
export const REVIEW: StepRead = {
  workflow: 'build',
  from: 'repo',
  dir: '/src/shop/flows/build',
  step: 'review',
  body: 'Read the change against its plan, and pass it or ask for another round.',
  source: '---\nkind: step\nagent: reviewer\nmodel: sonnet\n---\nRead the change against its plan, and pass it or ask for another round.\n',
  keys: [
    { key: 'agent', value: 'reviewer', meaning: 'what is attached to this node to do its work' },
    { key: 'model', value: 'sonnet', meaning: 'the model the session runs' },
  ],
  agentSkills: null,
  factory: FACTORY,
  layers: {
    agent: 'reviewer',
    instructions: '## Your role\n\nYou read a change.\n\n### What you refuse\n\nA weakened test.',
    custom: 'Be terse.',
    factory: null,
    agentSkills: ['review-a-change'],
    policy: 'Read the change against its plan.\n\nSay why.',
    addedSkills: [],
    fence: [],
    task: null,
    via: 'prompt',
  },
  hired: null,
  hiredIn: [],
  hiring: { refused: null, agents: [{ name: 'reviewer', description: 'Reads a change, and passes it or asks for another.' }] },
  shares: {
    agent: {
      skills: [{ name: 'review-a-change', from: 'factory', foundIn: null, description: 'How to review a change.' }],
      mcp: ['linear'],
      rules: AGENT_RULES,
    },
    step: {
      skills: Array.from({ length: 8 }, (_, i) => ({
        name: `skill-${i + 1}`,
        from: null,
        foundIn: `/src/shop/skills/skill-${i + 1}`,
        description: null,
      })),
      mcp: ['playwright', 'github'],
      rules: OWN_RULES,
    },
  },
  layerWords: [
    { layer: 'instructions', words: 412 },
    { layer: 'custom', words: 2 },
    { layer: 'folder', words: null },
    { layer: 'factory', words: 0 },
    { layer: 'policy', words: 8 },
  ],
  settings: [
    { key: 'model', value: 'sonnet', from: 'step', agentValue: 'opus' },
    { key: 'effort', value: 'high', from: 'agent', agentValue: null },
  ],
  secrets: [{ as: 'GITHUB_TOKEN', name: 'github', key: 'token' }],
  checks: {
    chain: ['probe', 'parts', 'pictures', 'push', 'local', 'ci'].map((name, i) => ({
      name,
      condition: name === 'ci' ? 'ci' : null,
      secrets: name === 'push' ? [{ as: 'REGISTRY_TOKEN', name: 'registry', key: 'publish-token' }] : [],
      after: i === 0 ? [] : [['probe', 'parts', 'pictures', 'push', 'local'][i - 1] ?? ''],
    })),
    retries: 2,
    failurePolicy: [{ action: 'FailStep', operator: 'In', codes: [78] }],
  },
  recentRuns: [{ id: 'run-1', brief: 'Add a cache', createdAt: '2026-12-01T10:00:00Z', factory: FACTORY, filed: true }],
};

/** A step whose file names no agent: its own words, nothing of an agent's. */
export const NO_AGENT: StepRead = {
  ...REVIEW,
  keys: [],
  layers: { ...REVIEW.layers, agent: null, instructions: null, custom: null, agentSkills: [] },
  shares: { agent: null, step: { skills: [], mcp: [], rules: [] } },
  settings: [],
  secrets: [],
  checks: { chain: [], retries: null, failurePolicy: [] },
  recentRuns: [],
};

/** What `review` signs off with: the reviewer's field, then the one `review`'s own schema adds. */
const REVIEW_SIGNED_OFF = {
  ...SIGNED_OFF,
  file: 'review.schema.json',
  owners: { ...SIGNED_OFF.owners, again: { by: 'step' as const, name: 'review', file: 'review.schema.json' } },
};

/**
 * The workflow `build` as the page reads it for `read`: its `review` step signing off with `REVIEW_SIGNED_OFF`, and naming the agent,
 * model and effort the step's own page says, so the head and the keys agree.
 * @param read The step's page the workflow is read beside.
 */
export const workflowOf = (read: StepRead) => ({
  ...BUILD,
  steps: BUILD.steps.map((one) =>
    one.name === 'review'
      ? { ...one, spec: { ...one.spec, agent: read.layers.agent, model: 'sonnet', effort: 'high' }, output: REVIEW_SIGNED_OFF }
      : one,
  ),
  nodes: [{ name: 'review', keys: read.layers.agent === null ? { kind: 'step' } : { kind: 'step', agent: read.layers.agent } }],
});

/** The workflow of the default read. */
export const WORKFLOW = workflowOf(REVIEW);

/** Where the page is read: the stories' factory, on the repository it names. */
export const PLACE = { factory: FACTORY };


/**
 * The step page's reads seeded for a story, under the keys the page asks them by, in a column `width` pixels wide, as the frame's main is:
 * the parts lay out by the room they have, so no read goes to the network.
 * @param props.read The step's page the api answers.
 * @param props.width The column's width in pixels.
 * @param props.children What is drawn in it.
 */
export function StepGround({ read = REVIEW, width, children }: { read?: StepRead; width: number; children: ReactNode }) {
  const client = seeded([
    [stepQuery('repo', 'build', 'review', PLACE).queryKey, read],
    [workflowQuery('repo', 'build', PLACE).queryKey, workflowOf(read)],
    [agentQuery('repo', 'reviewer', PLACE).queryKey, reviewer],
    [storeQuery.queryKey, yourStore],
    ...scales,
  ]);
  return createElement(QueryClientProvider, { client }, createElement('div', { className: '@container/page', style: { width }, 'data-ground': '' }, children));
}
