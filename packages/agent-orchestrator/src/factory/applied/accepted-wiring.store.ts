/**
 * The accepted starts as a tree's `factory.json` holds them: written into a render's wiring (`acceptedInto`).
 */
import { Schema } from 'effect';
import { acceptedOf, offeredBy } from './accepted.ts';
import type { Entry } from './applied.store.ts';

/**
 * `render` with the suggested starts `accepts` names written into its `factory.json`: a card start as a trigger and a time as a
 * schedule (`acceptedOf`), a trigger the template defines by that name kept as it is. The render itself where none is accepted.
 * @param render What the template rendered.
 * @param accepts The names of the suggested starts the factory accepted; undefined for none.
 */
export function acceptedInto<R extends { entries: readonly Entry[] }>(render: R, accepts: readonly string[] | undefined) {
  if (accepts === undefined || accepts.length === 0) return render;
  const { triggers, schedules } = acceptedOf(offeredBy(render.entries), { held: accepts, accept: [], decline: [] });
  if (triggers.length === 0 && schedules.length === 0) return render;
  const entries = render.entries.map((entry) => {
    if (entry.path !== 'factory.json') return entry;
    const wiring = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown))(entry.bytes.toString('utf8')) as Record<string, unknown>;
    const own = (wiring.triggers ?? {}) as Record<string, unknown>;
    const took = Object.fromEntries(
      triggers.flatMap((t) =>
        Object.hasOwn(own, t.name)
          ? []
          : [[t.name, { selector: t.labelSelector, target: { kind: 'Workflow', name: t.workflow }, since: '' }] as const],
      ),
    );
    const next = {
      ...wiring,
      ...(triggers.length ? { triggers: { ...own, ...took } } : {}),
      ...(schedules.length ? { schedules: Object.fromEntries(schedules.map(({ workflow, ...s }) => [workflow, s])) } : {}),
    };
    return { ...entry, bytes: Buffer.from(`${JSON.stringify(next, null, 2)}\n`) };
  });
  return { ...render, entries };
}
