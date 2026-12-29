import { useEffectEvent, useLayoutEffect, useState, type RefObject } from 'react';
import { useReactFlow } from '@xyflow/react';
import type { GraphScene } from '@/lib/runsGraph';
import { lightAfter, litOf, type Light, type LightPress } from '@/lib/runsGraphLight';
import { framedView, pickedView, type Places, type Room } from '@/lib/runsGraphPlaces';
import { useReducedMotion } from '@/lib/useReducedMotion';

/** How long the view takes to go to what is lit, in milliseconds. */
const TAKES = 280;

/** What the view stands by: the whole graph, taken again as it changes; what is lit, taken again as the room does; or a person's hand. */
export type Placed = 'whole' | 'light' | 'hand';

/**
 * What a person lit on the graph, the ids it lights, and what a press does: it changes the light by `lightAfter` and brings the view to
 * what it lit. Letting go moves nothing. A light goes out once its run or the last of its count has left the graph.
 * @param scene What the graph draws.
 * @param laid Where it stands once every list that travels is at its end.
 * @param room The room it is drawn in.
 * @param placedRef What the view stands by, which a press writes.
 */
export function useGraphLight(scene: GraphScene, laid: Places, room: Room, placedRef: RefObject<Placed>) {
  const flow = useReactFlow();
  const still = useReducedMotion();
  const [light, setLight] = useState<Light | null>(null);
  const lit = litOf(scene, light);
  if (light !== null && lit === null) setLight(null);
  const show = (next: Light, duration: number) => {
    const ids = litOf(scene, next);
    const pick = next.kind === 'run' ? laid.places.find((place) => place.id === next.id) : undefined;
    const places = laid.places.filter((place) => ids?.has(place.id));
    if (places.length === 0) return;
    const view = pick ? pickedView(pick, flow.getZoom(), room) : framedView(places, room);
    placedRef.current = 'light';
    void flow.setViewport(view, { duration: still ? 0 : duration, interpolate: 'linear' });
  };
  const press = (pressed: LightPress) => {
    const next = lightAfter(light, pressed);
    if (next === light) return;
    setLight(next);
    if (next !== null) show(next, TAKES);
    else if (placedRef.current === 'light') placedRef.current = 'hand';
  };
  const { width, height, foot } = room;
  const showAgain = useEffectEvent(() => {
    if (light !== null && placedRef.current === 'light') show(light, 0);
  });
  useLayoutEffect(() => showAgain(), [width, height, foot]);
  const picked = lit !== null && light?.kind === 'run' ? light.id : null;
  return { light: lit === null ? null : light, lit, picked, press };
}
