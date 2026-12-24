/**
 * How an event about one attempt is written into that attempt's fold (`foldInto`), for `fold` in `domain.ts`: pure, as the fold
 * is. Its end is `domain.ts`'s own (`endAttempt`).
 */
import type { Attempt, Event } from './domain.ts';
import { holdInto } from './deadline.ts';

/** An `image` entry `e` written into its attempt's fold `a`: each of the code, the harness's version and the mode it names, the latest. */
function imageInto(a: Attempt, e: Extract<Event, { kind: 'image' }>) {
  if (e.image !== undefined) a.image = e.image;
  if (e.harnessVersion !== undefined) a.harnessVersion = e.harnessVersion;
  if (e.ranIn !== undefined) a.ranIn = e.ranIn;
}

/**
 * An event about one attempt, `e`, written into that attempt's fold `a`: every one but its end (`endAttempt`, `domain.ts`).
 * @param a The attempt's fold, written in place.
 * @param e The event about the attempt.
 */
export function foldInto(
  a: Attempt,
  e: Extract<Event, { kind: 'spawned' | 'measured' | 'exited' | 'counted' | 'denied' | 'image' | 'gap' | 'process' | 'held' | 'released' }>,
) {
  switch (e.kind) {
    case 'spawned':
      a.spawnedAt = e.at;
      if (e.mono) a.spawnedMono = e.mono;
      a.error = e.error;
      return;
    case 'measured':
      a.usage = { ...a.usage, ...e.usage };
      return;
    case 'exited':
      a.exitCode = e.exitCode;
      return;
    case 'counted':
      a.usage = e.usage;
      return;
    case 'denied':
      a.denials = [
        ...(a.denials ?? []),
        {
          tool: e.tool,
          ...(e.what === undefined ? {} : { what: e.what }),
          ...(e.command === undefined ? {} : { command: e.command }),
          ...(e.unchecked === undefined ? {} : { unchecked: e.unchecked }),
        },
      ];
      return;
    case 'image':
      imageInto(a, e);
      return;
    case 'gap':
      if (a.gapSince === undefined && e.mono) a.gapMono = e.mono;
      a.gapSince ??= e.at;
      return;
    case 'process':
      delete a.gapSince;
      delete a.gapMono;
      if (e.pid !== undefined) a.processes = [...(a.processes ?? []), e.pid];
      return;
    case 'held':
    case 'released':
      holdInto(a, e);
  }
}
