/**
 * What a pass allocates, by the inspector's sampling heap profiler: `allocationOf(run)` runs one call under it and returns the bytes it
 * allocated, the objects already collected counted, and `sitesOf(profiles, checkout)` folds profiles into the sites that allocated most,
 * by the frame that allocated and by the nearest frame of this checkout above it. It imports only Node's built-ins, so a fixture can
 * prove the profiler's flags without the api.
 */
import { Session } from 'node:inspector/promises';
import type { HeapProfiler } from 'node:inspector';
import path from 'node:path';

/** The profiler's average sample interval, in bytes: the protocol's default, Poisson-distributed. */
export const SAMPLING_INTERVAL = 32768;

/** One profile the sampling heap profiler returned: a tree of the frames that allocated, each with the bytes it allocated itself. */
export type Profile = HeapProfiler.SamplingHeapProfile;

/**
 * What `HeapProfiler.startSampling` takes: Node's typed `samplingInterval`, and the two flags that make the profile count the objects a
 * major or a minor collection already freed, which the DevTools Protocol defines (the HeapProfiler domain's command `startSampling`,
 * js_protocol.pdl) and Node's types do not list. Without them the profile reports only the objects alive when it stops.
 */
type Sampling = HeapProfiler.StartSamplingParameterType & {
  includeObjectsCollectedByMajorGC?: boolean;
  includeObjectsCollectedByMinorGC?: boolean;
};

/** The bytes a profile's frames allocated themselves, summed over its tree. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: the checker cannot infer what calls itself
const bytesOf = (node: HeapProfiler.SamplingHeapProfileNode): number =>
  node.selfSize + node.children.reduce((sum, c) => sum + bytesOf(c), 0);

/**
 * `run` under the sampling heap profiler: how long it took, the bytes it allocated with the collected objects counted, and the profile.
 * @param run The call to profile; the profiler slows it, so its time is an upper bound.
 */
export async function allocationOf(run: () => Promise<unknown>) {
  const session = new Session();
  session.connect();
  try {
    await session.post('HeapProfiler.enable');
    const sampling: Sampling = {
      samplingInterval: SAMPLING_INTERVAL,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    };
    await session.post('HeapProfiler.startSampling', sampling);
    const t0 = performance.now();
    await run();
    const ms = performance.now() - t0;
    const { profile } = await session.post('HeapProfiler.stopSampling');
    return { ms, bytes: bytesOf(profile.head), profile };
  } finally {
    session.disconnect();
  }
}

/** One site that allocated: its function, where it is, the bytes it allocated and its share of all the profiles allocated. */
export type Site = { functionName: string; at: string; bytes: number; share: number };

/** Where bytes with no frame of the checkout's `packages/` or `apps/` above them are filed in `nemiaSites`. */
const NO_FRAME_OF_OURS = { functionName: '(no frame of ours)', at: '(none)' };

/** How many sites each list keeps. */
const TOP = 25;

/** The path of a frame's script relative to `checkout`, or as it is outside it; `(native)` where it has none. */
const fileOf = (url: string, checkout: string) => {
  if (url === '') return '';
  const file = url.startsWith('file://') ? decodeURIComponent(url.slice('file://'.length)) : url;
  if (!path.isAbsolute(file)) return file;
  const relative = path.relative(checkout, file);
  return relative.startsWith('..') ? file : relative;
};

/** Whether `file`, relative to the checkout, is code of a package or an app of it, not a dependency's. */
const isNemia = (file: string) => /^(packages|apps)\//.test(file) && !file.includes('node_modules');

/** A frame as the site it names: its function and `file:line` (the profiler's lines are 0-based). */
const siteOf = (frame: HeapProfiler.SamplingHeapProfileNode['callFrame'], checkout: string) => {
  const file = fileOf(frame.url, checkout);
  return {
    functionName: frame.functionName === '' ? '(anonymous)' : frame.functionName,
    file,
    at: file === '' ? '(native)' : `${file}:${frame.lineNumber + 1}`,
  };
};

/** The top `TOP` of `bytes` by key, each with its share of `total`. */
const topOf = (bytes: Map<string, { functionName: string; at: string; bytes: number }>, total: number) =>
  [...bytes.values()]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, TOP)
    .map((s) => ({ ...s, share: total === 0 ? 0 : s.bytes / total }) satisfies Site);

/**
 * The sites that allocated most across `profiles`: `sites` by each frame's own bytes, `nemiaSites` by the nearest frame, itself
 * included, whose file is under the checkout's `packages/` or `apps/` (so the bytes a builtin or a dependency allocated are named by the
 * code of ours that called it, and those with none above them are one row, `(no frame of ours)`), each the top 25 with their bytes and
 * share.
 * @param profiles The profiles to fold, each from `allocationOf`.
 * @param checkout The checkout's root, which file paths are made relative to.
 */
export function sitesOf(profiles: readonly Profile[], checkout: string) {
  const own = new Map<string, { functionName: string; at: string; bytes: number }>();
  const nemia = new Map<string, { functionName: string; at: string; bytes: number }>();
  let total = 0;
  const add = (into: typeof own, site: { functionName: string; at: string }, bytes: number) => {
    const key = `${site.functionName} ${site.at}`;
    const held = into.get(key);
    if (held) held.bytes += bytes;
    else into.set(key, { functionName: site.functionName, at: site.at, bytes });
  };
  const walk = (node: HeapProfiler.SamplingHeapProfileNode, nearest: ReturnType<typeof siteOf> | undefined) => {
    const site = siteOf(node.callFrame, checkout);
    const near = isNemia(site.file) ? site : nearest;
    if (node.selfSize > 0) {
      total += node.selfSize;
      add(own, site, node.selfSize);
      add(nemia, near ?? NO_FRAME_OF_OURS, node.selfSize);
    }
    for (const child of node.children) walk(child, near);
  };
  for (const profile of profiles) walk(profile.head, undefined);
  return { sites: topOf(own, total), nemiaSites: topOf(nemia, total) };
}
