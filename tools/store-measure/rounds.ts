/**
 * The second run shape of the seed (`seed.ts --rounds N`): one finished build run of N rounds, which the page measure opens
 * (`page.ts`). Four session steps, `design`, `implement`, `review` (looping back to implement) and `land`; implement and review
 * each run N times, the last round's review answering `again: false`. Closeouts weigh what the real ones handed to a build run did
 * (a 25 KB intake closeout for design's, 8 KB of findings for a review's), and pictures are noise PNGs written into each step's files
 * folder as a run's collection leaves them, so every machine seeds the same bytes.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { App } from './report.ts';
import { getJson } from './report.ts';

/** The id of the run the seed writes under `--rounds`. */
export const ROUNDS_RUN = 'measure-rounds-01';

/** The size of each picture a step hands over. */
const PICTURE = { width: 320, height: 200 } as const;

/** About 4 KB of closeout text. */
const BODY = 'The change is made as briefed and its checks are read. '.repeat(75);

/** About 24 KB, the size of the intake closeout a build run is handed. */
const DESIGN_BODY = 'The intent says what the change is for, what it keeps and what it leaves alone. '.repeat(310);

/** About 8 KB, the size of the design closeout a review is handed. */
const REVIEW_BODY = 'The finding names the file, the line and what to do next about it. '.repeat(120);

/** How many pictures a step hands over: design 2, implement 2 a round, review 1 a round. */
const PICTURES = { design: 2, implement: 2, review: 1 } as const;

/** What review's output declares: whether another round is asked, and the findings. */
const REVIEW_SCHEMA = {
  type: 'object',
  properties: { again: { type: 'boolean' }, findings: { type: 'array', items: { type: 'string' } } },
  required: ['again', 'findings'],
  additionalProperties: false,
};

/**
 * The steps of the run as the frozen store holds them.
 * @param rounds How many rounds the loop runs.
 * @param nodeText The text each node carries.
 */
export const buildSteps = (rounds: number, nodeText: string) => {
  const step = (name: string, after: string[], more: object = {}) => ({
    name,
    after,
    body: `Do the ${name} of the change and say what you did.\n\n${nodeText}`,
    harness: 'claude',
    workspace: 'folder',
    permissionMode: 'dontAsk',
    ...more,
  });
  return [
    step('design', []),
    step('implement', ['design']),
    step('review', ['implement'], { loop: 'implement', rounds, output: { file: 'review.schema.json', schema: REVIEW_SCHEMA } }),
    step('land', ['review']),
  ];
};

/** The task of `step` in round `round`, named as a try of the step is (`stepTaskId`, record.ts). */
const taskOf = (step: string, round: number) => (round <= 1 ? `${ROUNDS_RUN}-${step}` : `${ROUNDS_RUN}-${step}-try${round}`);

/**
 * The record of the run, its looping steps in the last round and the earlier rounds as tries, oldest first.
 * @param rounds How many rounds the loop ran.
 * @param at When the run began, in ms.
 * @param wf The store's root.
 * @param volume The volume's folder.
 * @param stepsFiles The frozen steps' name.
 * @param workflowDir The workflow's folder.
 */
export function roundsRecord(rounds: number, at: number, wf: string, volume: string, stepsFiles: string, workflowDir: string) {
  const work = path.join(wf, 'runs', ROUNDS_RUN, 'work');
  const earlier = (step: string) =>
    Array.from({ length: rounds - 1 }, (_, i) => ({ taskId: taskOf(step, i + 1), cause: 'round' as const }));
  return {
    id: ROUNDS_RUN,
    place: { kind: 'folder' },
    workspace: work,
    brief: `Measure a build run of ${rounds} rounds\n\nA finished build run written by the store's measure.`,
    workflowDir,
    stepsFiles,
    factory: 'measure',
    createdAt: new Date(at).toISOString(),
    steps: {
      design: { taskId: `${ROUNDS_RUN}-design`, workspace: path.join(work, 'design') },
      implement: { taskId: taskOf('implement', rounds), workspace: path.join(work, 'implement'), tries: earlier('implement') },
      review: { taskId: taskOf('review', rounds), workspace: path.join(work, 'review'), tries: earlier('review') },
      land: { taskId: `${ROUNDS_RUN}-land`, workspace: path.join(work, 'land') },
    },
  };
}

/**
 * A PNG of noise, `width` by `height`, the same bytes for the same `seed`: signature, header, one data chunk, end.
 * @param width The width in pixels.
 * @param height The height in pixels.
 * @param seed What the noise starts from.
 */
function pngOf(width: number, height: number, seed: number) {
  const stride = width * 3 + 1;
  const rows = Buffer.alloc(stride * height);
  let state = (seed + 1) * 2654435761;
  for (let y = 0; y < height; y++) {
    for (let i = 1; i < stride; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      rows[y * stride + i] = state >>> 24;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** One closeout of the run, with the pictures its step handed over written under the step's files folder. */
function closeoutOf(wf: string, step: keyof typeof PICTURES | 'land', round: number, rounds: number, serial: { next: number }) {
  const folder = path.join(wf, 'runs', ROUNDS_RUN, 'artifacts', step);
  const names = Array.from({ length: step === 'land' ? 0 : PICTURES[step] }, (_, k) =>
    step === 'design' ? `design-${k + 1}.png` : `round-${round}-${k + 1}.png`,
  );
  fs.mkdirSync(folder, { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(folder, name), pngOf(PICTURE.width, PICTURE.height, serial.next++));
  const base = { outcome: 'done', needs: null, artifacts: names.map((name) => ({ path: path.join(folder, name) })) };
  if (step === 'design') return { ...base, summary: 'Designed it.', body: DESIGN_BODY };
  if (step === 'land') return { ...base, summary: 'Landed it.', body: BODY };
  if (step === 'implement')
    return {
      ...base,
      summary: `Implemented round ${round}.`,
      body: BODY,
      replies: round === 1 ? [] : [{ finding: 'a finding of the last review', answer: 'fixed', why: 'It reads as asked now.' }],
    };
  const again = round < rounds;
  return {
    ...base,
    summary: again ? 'Findings are still open.' : 'Nothing is left to change.',
    body: REVIEW_BODY,
    again,
    findings: again ? [`a finding of round ${round}`] : [],
  };
}

/**
 * Every task of the run, one settled, succeeded task a step and round, in time order: design, then implement and review a round, then land.
 * @param written Writes a task's events as rows of the store.
 * @param events Makes the events of one task.
 * @param wf The store's root.
 * @param at When the run began, in ms.
 * @param rounds How many rounds the loop ran.
 */
export function roundsJournaled(
  written: (task: string, events: readonly unknown[]) => void,
  events: (task: string, step: string, at: number, closeout: object, cwd: string) => unknown[],
  wf: string,
  at: number,
  rounds: number,
) {
  const serial = { next: 0 };
  const work = (step: string) => path.join(wf, 'runs', ROUNDS_RUN, 'work', step);
  const order: [string, string, number][] = [['design', `${ROUNDS_RUN}-design`, 1]];
  for (let r = 1; r <= rounds; r++) order.push(['implement', taskOf('implement', r), r], ['review', taskOf('review', r), r]);
  order.push(['land', `${ROUNDS_RUN}-land`, 1]);
  for (const [i, [step, task, round]] of order.entries()) {
    const closeout = closeoutOf(wf, step as keyof typeof PICTURES | 'land', round, rounds, serial);
    written(task, events(task, step, at + i * 2000, closeout, work(step)));
  }
  return { pictures: serial.next };
}

/** What the run reads as through the api, and its pictures. */
type RoundsRead = {
  run: string;
  rounds: number;
  state: string;
  current: { implement: number; review: number };
  pictures: { count: number; bytes: number; served: number };
};

/**
 * Why a read-back is not a finished build run of `rounds` rounds with every picture `written` served, or nothing where it is one.
 * @param read What the api served of the run.
 * @param rounds How many rounds were written.
 * @param written How many pictures were written.
 */
export function roundsRefusal(read: RoundsRead, rounds: number, written: number) {
  const { state, current, pictures } = read;
  const wrong = [
    state !== 'succeeded' && `state ${state}`,
    (current.implement !== rounds || current.review !== rounds) && `rounds ${current.implement}/${current.review}`,
    pictures.count !== written && `${pictures.count} pictures listed of ${written} written`,
    pictures.served !== pictures.count && `${pictures.served} of ${pictures.count} pictures served as PNG`,
  ].filter(Boolean);
  return wrong.length === 0
    ? undefined
    : `the run ${ROUNDS_RUN} does not read as a finished build run of ${rounds} rounds (${wrong.join(', ')}): read rounds.ts against what the api serves for a run`;
}

/** The slice of the run the api serves that the read-back looks at. */
type ServedRun = {
  status: {
    status: string;
    steps: { name: string; current: { round: number } | null; products?: { count: number } }[];
  };
};

/** The slice of a page of a step's files the read-back looks at. */
type ServedFiles = { files: { items: { url?: string }[]; next: string | null } };

/**
 * The run as the api serves it: its state, the round each looping step is on, and each picture of the steps' files folders fetched.
 * @param app The api's app over the seeded store.
 * @param token The person's token.
 * @param rounds How many rounds were written.
 */
export async function roundsRead(app: App, token: string, rounds: number) {
  const run = (await getJson(app, `/api/runs/${ROUNDS_RUN}`, token)) as ServedRun;
  const roundOf = (name: string) => run.status.steps.find((step) => step.name === name)?.current?.round ?? 0;
  const urls: string[] = [];
  for (const step of run.status.steps.filter(({ products }) => products !== undefined))
    for (let from: string | null = ''; from !== null; ) {
      const asked = `/api/runs/${ROUNDS_RUN}/steps/${step.name}?include=files&filesLimit=500${from === '' ? '' : `&filesFrom=${encodeURIComponent(from)}`}`;
      const { files } = (await getJson(app, asked, token)) as ServedFiles;
      urls.push(...files.items.flatMap((file) => file.url ?? []));
      from = files.next;
    }
  let bytes = 0;
  let served = 0;
  for (const url of urls) {
    const res = await app.request(url, { headers: { authorization: `Bearer ${token}` } });
    const body = Buffer.from(await res.arrayBuffer());
    if (res.status === 200 && res.headers.get('content-type')?.startsWith('image/png')) {
      served++;
      bytes += body.length;
    }
  }
  return {
    run: ROUNDS_RUN,
    rounds,
    state: run.status.status,
    current: { implement: roundOf('implement'), review: roundOf('review') },
    pictures: { count: urls.length, bytes, served },
  } satisfies RoundsRead;
}
