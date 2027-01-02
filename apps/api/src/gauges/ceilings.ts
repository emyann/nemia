/**
 * The cap on runs in flight, and the runs it counts and holds, and what the last pass cost: what the Factory says over its floor
 * (`GET /api/daemon?include=ceilings`, the server group). And the process's metrics as JSON (`GET /api/metrics`, `metricsOf`): each `{
 * name, type,
 * description, attributes }` and its value — a counter's `count`, a gauge's `value`, or a histogram's `count`, `sum`, `min`, `max` and
 * `buckets`, each the observations at most `le`, counted from the first bucket on (cumulative, as OpenTelemetry's are not). Its `type` is
 * Effect's own word for the kind; a kind the api keeps none of is answered with its name and kind alone.
 */
import { Effect, type Metric } from 'effect';
import { lastCeilings, lastPassCost, slotsRead, slotWord } from 'agent-orchestrator';
import type { Ceilings, MetricRead } from 'objects';
import type { Served } from '../layer.ts';

export type { Ceilings, MetricRead };

/**
 * The cap on runs in flight, and the runs it counts and holds (objects' `Ceilings`), as the package judges them between passes
 * (`slotsRead`) — every run read as a pass reads it, off one look at the harnesses — with
 * what the last pass ran with (`last`, `lastCeilings`: null before any pass wrote them) and cost (`pass`, `lastPassCost`). Read through
 * the request's engine; the cap, before any pass wrote one, is the store's settings' `maxRuns` (`StoreConfig`, which `inRequest` gives from
 * the app's layer, `storeConfigLayer(env)`: `WF_MAX_RUNS`). Over the app's informer
 * (`Informer`, in the request's services), a run it serves as ended at rest is left out unjudged (`slotsRead`); every run is judged where
 * the app keeps none, or under `WF_VERIFY_REST=1`. `inFlight` names the runs that count against the cap, oldest first, null with no cap;
 * `held` the runs it holds, each with `nemia get runs`'s words on its roots (`slotWord`).
 * @param s The request's services, its caller and the place it is answered in.
 */
export async function ceilingsOf(s: Served) {
  const [{ cap, inFlight, held }, last, pass] = await s.inRequest(Effect.all([slotsRead(), lastCeilings(s.home), lastPassCost(s.home)]));
  return {
    last: last ?? null,
    cap,
    inFlight,
    held: [...held].map(([run, slot]) => ({ run, ...slot, word: slotWord(slot) })),
    pass: pass ?? null,
  };
}

/**
 * The metrics of a registry's snapshot (`Metric.snapshot`) as JSON (`MetricRead`), by name and then attributes.
 * @param snapshot The registry's metrics, as Metric.snapshot reads them.
 */
export const metricsOf = (snapshot: ReadonlyArray<Metric.Metric.Snapshot>) =>
  snapshot
    .map((m) => {
      const head = { name: m.id, type: m.type, description: m.description ?? null, attributes: { ...m.attributes } };
      switch (m.type) {
        case 'Counter':
          return { ...head, count: Number(m.state.count) };
        case 'Gauge':
          return { ...head, value: Number(m.state.value) };
        case 'Histogram': {
          const { count, sum, min, max, buckets } = m.state;
          return { ...head, count, sum, min, max, buckets: buckets.map(([le, n]) => ({ le, count: n })) };
        }
        default:
          return head;
      }
    })
    .sort(
      (a, b) => a.name.localeCompare(b.name) || JSON.stringify(a.attributes).localeCompare(JSON.stringify(b.attributes)),
    ) satisfies MetricRead[] as MetricRead[];
