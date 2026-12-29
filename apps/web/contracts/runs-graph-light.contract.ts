/**
 * What a press lights on the graph of the runs in flight (apps/web, src/lib/runsGraphLight.ts): what is lit after a press (`lightAfter`),
 * whether a count is drawn pressed (`countOn`), and whether a run or parts to come are drawn lit, the rest dim (`litBy`). One thing is
 * lit at a time: a run a person picked, with its chain, or a count, with its runs.
 *
 * What stands behind a run is handed in, worked out by `behindOf` (runs-graph.contract.ts), which the verifier leaves bounded. That a
 * light goes out once its run leaves the graph or its count is empty is over every run at once: `test/runs-graph-light.test.ts` holds it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunCount } from './runs-graph.contract.ts';

/** A count a press lights: the open runs by what they do now, and the runs nothing links. */
export type LightCount = RunCount | 'lone';

/** What is lit: a run a person picked, or a count they pressed. */
export type Light = { readonly kind: 'run'; readonly id: string } | { readonly kind: 'count'; readonly count: LightCount };

/** A press: on a run, on a count with the runs in it, or one that lets go of what is lit: the ground, Fit or Escape. */
export type LightPress =
  | { readonly kind: 'run'; readonly id: string }
  | { readonly kind: 'count'; readonly count: LightCount; readonly ids: readonly string[] }
  | { readonly kind: 'out' };

/** Whether the run `id` is the one picked. */
const picks = (light: Light | null, id: string) => light !== null && light.kind === 'run' && light.id === id;

/** Whether the count is what is lit: itself, or its one run where it holds one alone. */
const lights = (light: Light | null, count: LightCount, ids: readonly string[]) =>
  light !== null && (light.kind === 'count' ? light.count === count : ids.length === 1 && ids[0] === light.id);

const countOnSpec = spec<(light: Light | null, count: LightCount, ids: readonly string[]) => boolean>({
  ensures: {
    aCountLitIsPressed: {
      description: 'A count that is lit is drawn pressed, and no other count beside it',
      condition: ({ input: [light, count], output }) => light === null || light.kind !== 'count' || output === (light.count === count),
    },
    aCountOfOneIsItsRun: {
      description: 'While a run is picked, a count is drawn pressed exactly where it holds that run alone',
      condition: ({ input: [light, , ids], output }) =>
        light === null || light.kind !== 'run' || output === (ids.length === 1 && ids[0] === light.id),
    },
    nothingLitNonePressed: {
      description: 'With nothing lit no count is drawn pressed',
      condition: ({ input: [light], output }) => light !== null || !output,
    },
  },
});
/** `countOn`'s type, which src/lib/runsGraphLight.ts takes. */
export type CountOn = Implementation<typeof countOnSpec>;

const lightAfterSpec = spec<(light: Light | null, press: LightPress) => Light | null>({
  ensures: {
    aPressPicksARun: {
      description: 'A press on a run that is not picked picks it, whatever was lit before',
      condition: ({ input: [light, press], output }) => press.kind !== 'run' || picks(light, press.id) || picks(output, press.id),
    },
    aSecondPressLetsARunGo: {
      description: 'A press on the run that is picked lets it go, and nothing is lit',
      condition: ({ input: [light, press], output }) => press.kind !== 'run' || !picks(light, press.id) || output === null,
    },
    aCountLightsItsRuns: {
      description: 'A press on a count of several runs that is not lit lights that count',
      condition: ({ input: [light, press], output }) =>
        press.kind !== 'count' ||
        press.ids.length < 2 ||
        lights(light, press.count, press.ids) ||
        (output !== null && output.kind === 'count' && output.count === press.count),
    },
    aCountOfOnePicksItsRun: {
      description: 'A press on a count of one run that is not lit picks that run',
      condition: ({ input: [light, press], output }) =>
        press.kind !== 'count' ||
        press.ids.length !== 1 ||
        lights(light, press.count, press.ids) ||
        press.ids.every((id) => picks(output, id)),
    },
    aSecondPressPutsACountOut: {
      description: 'A press on the count that is lit, or on the count of the one run that is picked, puts the light out',
      condition: ({ input: [light, press], output }) =>
        press.kind !== 'count' || press.ids.length === 0 || !lights(light, press.count, press.ids) || output === null,
    },
    aCountOfNoneDoesNothing: {
      description: 'A press on a count that holds no run leaves what is lit as it is',
      condition: ({ input: [light, press], output }) => {
        if (press.kind !== 'count' || press.ids.length > 0) return true;
        if (light === null) return output === null;
        if (output === null) return false;
        if (light.kind === 'run') return output.kind === 'run' && output.id === light.id;
        return output.kind === 'count' && output.count === light.count;
      },
    },
    theRestLetsGo: {
      description: 'A press on the ground, Fit and Escape put out whatever is lit',
      condition: ({ input: [, press], output }) => press.kind !== 'out' || output === null,
    },
  },
});
/** `lightAfter`'s type, which src/lib/runsGraphLight.ts takes. */
export type LightAfter = Implementation<typeof lightAfterSpec>;

/**
 * Something on the graph as a light falls on it: a run, or a run's parts to come, by its id; the counts it is in, none for parts to come;
 * and what stands behind it, however far (`behindOf` over every link drawn, a start's and the parts' to come among them).
 */
export type LightNode = { readonly id: string; readonly counts: readonly LightCount[]; readonly behind: readonly string[] };

const litBySpec = spec<(light: Light, node: LightNode, behindPick: readonly string[]) => boolean>({
  ensures: {
    aPickLightsItsChain: {
      description: 'With a run picked, that run is lit, and so is each one it stands behind and each one behind it',
      condition: ({ input: [light, node, behindPick], output }) =>
        light.kind !== 'run' ||
        (node.id !== light.id && !node.behind.includes(light.id) && !behindPick.includes(node.id)) ||
        output,
    },
    besideTheChainIsDim: {
      description: 'With a run picked, a run that only shares one before or behind with it is dim',
      condition: ({ input: [light, node, behindPick], output }) =>
        light.kind !== 'run' || !output || node.id === light.id || node.behind.includes(light.id) || behindPick.includes(node.id),
    },
    aCountLightsItsRunsAlone: {
      description: 'With a count lit, exactly the runs in it are lit, whatever they are linked to; parts to come are in none',
      condition: ({ input: [light, node], output }) => light.kind !== 'count' || output === node.counts.includes(light.count),
    },
  },
});
/** `litBy`'s type, which src/lib/runsGraphLight.ts takes: `behindPick` is what stands behind the run picked, empty for a count. */
export type LitBy = Implementation<typeof litBySpec>;
