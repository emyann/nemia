/**
 * The scales a word is ranked on (`RankWord`), for the stories that draw an effort or a permission mode: the step form's keys and the
 * models, held in the story's own query client, so its words are drawn with their level and neither read asks the network.
 */
import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { keyFormQuery } from '../src/lib/api/builder';
import { modelsQuery } from '../src/lib/api/models';
import { keyForm, models } from './fixtures/reviewer';

/** What the api serves of the scales, each under its query's key, for a client a story seeds itself (`seeded`). */
export const scales: ReadonlyArray<[readonly unknown[], unknown]> = [
  [keyFormQuery.queryKey, keyForm],
  [modelsQuery.queryKey, models],
];

/** Holds `children` once the client above them holds the scales, which it never asks for again. */
export function Scaled({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  useState(() => {
    for (const [queryKey, data] of scales) {
      client.setQueryDefaults(queryKey, { staleTime: Infinity });
      client.setQueryData(queryKey, data);
    }
  });
  return <>{children}</>;
}

/** The decorator of a story drawn under the stage's own client: its words are ranked, and its other reads are its own. */
export const scaled = (Story: () => ReactNode) => (
  <Scaled>
    <Story />
  </Scaled>
);
