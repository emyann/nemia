import { createContext } from 'react';

/**
 * The way to what the step said, its part's Said, from the closeout of a talk drawn away from it: a press, where what draws the talk shows
 * the part again in its place (the step's bar), or the address of the step's page at its Said (the session's page). Null where there is
 * none, and the closeout then offers no button.
 */
export const SaidAway = createContext<{ onPress: () => void } | { href: string } | null>(null);
