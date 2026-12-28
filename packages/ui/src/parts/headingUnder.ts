'use client';

import { createContext } from 'react';

/** The level a title takes under the section that holds it, by the document's outline: `h3`, but where a section's own heading is one. */
export const HeadingUnder = createContext<'h3' | 'h4'>('h3');
