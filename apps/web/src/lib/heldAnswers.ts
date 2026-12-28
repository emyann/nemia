import { createContext } from 'react';
import type { GateAnswers } from './viewContext.ts';

/** The answers of the gate held around what is drawn (`GateHeld`), null where none is: a view of its step answers with them. */
export const HeldAnswers = createContext<GateAnswers | null>(null);
