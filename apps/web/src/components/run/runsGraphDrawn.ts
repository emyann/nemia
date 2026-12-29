import { createContext } from 'react';
import type { Drawn } from '@/lib/runsGraphPlaces';

/** What the zoom draws in every place, which a place and the links at it read in the same render, so a link never leaves its shape. */
export const DrawnAs = createContext<Drawn>({ card: false, scale: 1 });
