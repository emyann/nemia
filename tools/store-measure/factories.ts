/**
 * The factories the loop's measure files in its copy (`loop.ts --factories <n>`): each made from a template Nemia ships with two of its
 * add-ons (`factoriesFiled`), the reads of the api that open a template, a factory's definitions or the server's readiness
 * (`factoryReads`), and how long a piece of work holds the thread at a stretch (`heldBy`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { type App, getJson } from './report.ts';

/** The template the factories are made from, and the add-ons each has. */
const TEMPLATE = 'sdlc';
const ADD_ONS = ['local-landing', 'accept-files'] as const;

/** The name of the factory filed `at`, counted from 1. */
const nameOf = (at: number) => `measured-${at}`;

/**
 * `count` factories filed in the copy at `root` through the Factory door, each on a volume folder of its own in the copy, pinned as the
 * api says the template and its add-ons are now. Nothing is rendered: the factory controller's first pass does it.
 * @param app The api over the copy.
 * @param token The token each read presents.
 * @param root The measure's folder, which holds the copy.
 * @param wf The copy's workflows' store.
 * @param count How many to file.
 */
export async function factoriesFiled(app: App, token: string, root: string, wf: string, count: number) {
  const { createFactoryAt } = await import('agent-orchestrator/testing');
  const template = (await getJson(app, `/api/templates/${TEMPLATE}`, token)) as { spec: { version: string } };
  const addOns = await Promise.all(
    ADD_ONS.map(async (name) => {
      const read = (await getJson(app, `/api/addons/${name}`, token)) as { spec: { version: string }; status: { digest: string } };
      return { name, source: name, version: read.spec.version, digest: read.status.digest };
    }),
  );
  for (let at = 1; at <= count; at++) {
    const name = nameOf(at);
    const volume = path.join(root, 'volumes', name);
    fs.mkdirSync(volume, { recursive: true });
    createFactoryAt(wf, {
      name,
      volumes: [{ path: volume, readOnly: false }],
      workflows: [],
      hires: {},
      schedules: {},
      template: { source: TEMPLATE, version: template.spec.version, addOns },
      tree: path.join(wf, 'factories', name),
    });
  }
}

/** The reads whose hold on the thread is measured, over the first factory filed. */
export const factoryReads = () => {
  const factory = `/api/factories/${nameOf(1)}`;
  const template = `/api/templates/${TEMPLATE}`;
  const namespace = `/api/namespaces/${nameOf(1)}`;
  return [
    '/api/factories',
    factory,
    `${factory}?include=settings`,
    `${factory}/commands`,
    '/api/factorycommands',
    `${factory}/template`,
    ...['workflows', 'agents', 'skills', 'programs', 'files'].map((kind) => `${factory}/template/${kind}`),
    '/api/templates',
    template,
    `${template}/workflows`,
    `${template}/agents`,
    '/api/addons',
    '/api/readiness',
    ...['workflows', 'agents', 'skills'].map((kind) => `${namespace}/${kind}`),
  ];
};

/** How long some work took, and the longest it held the thread at a stretch, in ms. */
export type Held = { took: number; held: number };

/**
 * `work` run once, timed, with the longest stretch the loop could not turn while it ran: the gap between two turns of `setImmediate`.
 * @param work The work, started once the loop is being watched.
 */
export async function heldBy(work: () => Promise<unknown>) {
  let live = true;
  let last = performance.now();
  let held = 0;
  const turned = () => {
    const now = performance.now();
    held = Math.max(held, now - last);
    last = now;
    if (live) setImmediate(turned);
  };
  setImmediate(turned);
  await new Promise((turn) => setImmediate(turn));
  held = 0;
  const from = performance.now();
  try {
    await work();
  } finally {
    await new Promise((turn) => setImmediate(turn));
    live = false;
  }
  return { took: last - from, held } satisfies Held;
}

/** How often the factory controller's pass runs beside the tick's, and the factories are asked for, in ms: the controller's backstop. */
const FACTORIES_EVERY_MS = 5_000;

/** How many times each read is asked, and the controller's pass run, alone. */
const ASKED = 3;

/** What the measure says of the factories: how many; and of the controller's pass, `GET /api/factories` and each read, what they took. */
export type FactoriesMeasure = {
  count: number;
  beside: { passes: number[]; list: number[] };
  pass: Held[];
  reads: Record<string, Held[]>;
};

/**
 * The controller's `pass` and `GET /api/factories`, each every `FACTORIES_EVERY_MS` until `done`, timed: what runs beside the tick.
 * @param list Asks for the factories.
 * @param pass One pass of the factory controller.
 * @param done Aborted when the tick's passes are over.
 */
export async function besideTick(list: () => Promise<unknown>, pass: () => Promise<unknown>, done: AbortSignal) {
  const every = async (work: () => Promise<unknown>) => {
    const took: number[] = [];
    while (!done.aborted) {
      const from = performance.now();
      await work();
      took.push(performance.now() - from);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, FACTORIES_EVERY_MS);
        done.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
      });
    }
    return took;
  };
  const [passes, listed] = await Promise.all([every(pass), every(list)]);
  return { passes, list: listed };
}

/**
 * The controller's `pass` and each of `factoryReads`, each run alone `ASKED` times, with what it took and held.
 * @param app The api over the copy.
 * @param token The token each read presents.
 * @param pass One pass of the factory controller.
 */
export async function heldAlone(app: App, token: string, pass: () => Promise<unknown>) {
  const times = async (work: () => Promise<unknown>) => {
    const held: Held[] = [];
    for (let i = 0; i < ASKED; i++) held.push(await heldBy(work));
    return held;
  };
  const reads: Record<string, Held[]> = {};
  const passes = await times(pass);
  for (const url of factoryReads()) reads[url] = await times(() => getJson(app, url, token));
  return { pass: passes, reads };
}
