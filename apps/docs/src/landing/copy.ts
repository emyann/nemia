/** The home page's words and figures, apart from its markup (`src/pages/index.astro`): what a section says is changed here alone. */

/** The line that installs Nemia, as the README and the docs give it. */
export const INSTALL = 'curl -fsSL https://github.com/emyann/nemia/releases/latest/download/install.sh | sh';

/** The repository, where the code is read. */
export const REPOSITORY = 'https://github.com/emyann/nemia';

/** What keeps the work under control: each card's drawing (`kind`), the hue that follows the pointer over it and how far
 * it turns at its rim, both in degrees, and its words. */
export const CONTROLS = [
  {
    kind: 'check',
    hue: 145,
    turn: 50,
    title: 'A command decides, not the agent',
    text: 'After a step, Nemia runs the check you wrote. If it fails, the agent gets the output and tries again.',
  },
  {
    kind: 'review',
    hue: 262,
    turn: 50,
    title: 'Another agent reviews',
    text: 'A reviewer that didn’t write the change reads it. What it finds goes back for another round.',
  },
  {
    kind: 'gate',
    hue: 40,
    turn: -25,
    title: 'It stops where you choose',
    text: 'Put a gate on a step, and nothing after it starts until you approve. Waiting costs nothing.',
  },
  {
    kind: 'budget',
    hue: 330,
    turn: 50,
    title: 'Every step can have a budget',
    text: 'Cap a step in dollars, all its tries together. Past the cap, Nemia starts nothing more for it until you raise it.',
  },
  {
    kind: 'lanes',
    hue: 200,
    turn: 50,
    title: 'Several changes at once',
    text: 'Each run works in its own copy of your repository, so you can have many in progress and lose track of none.',
  },
  {
    kind: 'machine',
    hue: 22,
    turn: 50,
    title: 'On your machine, with your account',
    text: 'Nemia runs on your laptop or your server. The agents are sessions of Claude Code or Codex, signed in as you.',
  },
] as const;

/** A workflow of three files, as Nemia loads it: each file's lines, the step it draws, and what its keys mean. */
export const FILES = [
  {
    step: 'implement',
    lines: [
      ['kind', 'step'],
      ['place', 'git'],
      ['agent', 'engineer'],
      ['check', 'npm test'],
      ['retries', '2'],
      ['budget', '20'],
    ],
    brief: 'Make the change the card asks for.\nAdd a test that fails without it.',
    notes: [
      ['agent', 'Who does the work: a file of its own, with its instructions and tools.'],
      ['check', 'What Nemia runs once the agent says it is done.'],
      ['budget', 'The most this step may cost, in dollars.'],
    ],
  },
  {
    step: 'review',
    lines: [
      ['kind', 'step'],
      ['place', 'git'],
      ['after', 'implement'],
      ['agent', 'reviewer'],
      ['loop', 'implement'],
      ['rounds', '3'],
      ['output', 'review.schema.json'],
      ['gate', 'true'],
    ],
    brief: 'Review the changes on this branch.\nSend back what is wrong, and say why.',
    notes: [
      ['loop', 'Where the work goes back when the reviewer finds something.'],
      ['rounds', 'How many times it may, before a person decides.'],
      ['gate', 'Nothing after this step starts until you approve.'],
    ],
  },
  {
    step: 'land',
    lines: [
      ['kind', 'step'],
      ['place', 'git'],
      ['after', 'review'],
      ['agent', 'engineer'],
      ['check', 'gh pr view --json state | grep MERGED'],
    ],
    brief: 'Merge the pull request of this branch.',
    notes: [
      ['after', 'It starts once the review passed and you approved it.'],
      ['check', 'GitHub says whether it merged, not the agent.'],
    ],
  },
] as const;

/** What a visitor can change of what Nemia comes with: each part, the docs page that shows how (`href`), and its words. */
export const PARTS = [
  { title: 'Steps', href: '/docs/nodes/', text: 'Add one, remove one, or send the work back to an earlier one.' },
  { title: 'Agents', href: '/docs/agents/', text: 'Choose who does each step, on which model, with which tools.' },
  { title: 'Gates', href: '/docs/gates/', text: 'Say where the work waits for your decision.' },
  { title: 'Checks', href: '/docs/checks/', text: 'Test the work with any command you can run.' },
  { title: 'Rules', href: '/docs/factories/#its-rules', text: 'Write down what every agent on the team must follow.' },
  { title: 'Skills', href: '/docs/skills/', text: 'Teach an agent how you work, or install a skill others share.' },
  { title: 'Add-ons', href: '/docs/attach-an-add-on/', text: 'Plug in a step that’s already written, or write your own.' },
  { title: 'Workflows', href: '/docs/workflows/', text: 'Keep ours, or start your own from an empty folder.' },
] as const;

/** The log of the sample run as it stands at its gate, which a page with no script or no motion shows whole. */
export const LOG = [
  { kind: 'agent', who: 'implement', text: 'reads the card and src/export.ts' },
  { kind: 'add', who: '+', text: ".option('--json', 'print the export as JSON')" },
  { kind: 'bad', who: 'check', text: 'npm test: 1 failed, back to the agent' },
  { kind: 'agent', who: 'implement', text: 'reads the output and fixes it' },
  { kind: 'good', who: 'check', text: 'npm test: passed' },
  { kind: 'agent', who: 'review', text: 'an empty export prints nothing, send it back' },
  { kind: 'add', who: '+', text: "if (rows.length === 0) return '[]'" },
  { kind: 'good', who: 'check', text: 'npm test: passed' },
  { kind: 'agent', who: 'review', text: 'no findings left' },
] as const;
