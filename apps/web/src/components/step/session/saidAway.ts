import { createContext } from 'react';

/**
 * The way to what the step said, its part's Said, from the closeout of a talk drawn away from it: the address of the step's page at its
 * Said. Null where there is none, and the closeout then offers no button.
 */
export const SaidAway = createContext<{ href: string } | null>(null);
