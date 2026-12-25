import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Level } from '@/components/look';
import { effortScaleOf, fenceScaleOf } from '@/lib/agentPage';
import { keyFormQuery } from '@/lib/api/builder';
import { modelsQuery } from '@/lib/api/models';
import { levelOf } from '@/lib/rank';

/** The word whose level is drawn, and the scale it is on: an effort's, by its harness and its model, or a fence's, by its harness. */
export type Ranked = {
  scale: 'effort' | 'fence';
  /** The word; null or undefined where none is set, which has no level. */
  word: string | null | undefined;
  /** The harness the session runs on; null or undefined for the default one. */
  harness: string | null | undefined;
  /** The model it runs on, which says how many efforts it takes. */
  model?: string | null | undefined;
};

/**
 * An effort's or a permission mode's word with its level before it, as small pips, its scale read from what the api serves of its harness
 * and its model; the word alone while the scale is read, where none is served, and where the word is unset or not on it.
 * @param props.children What is written in place of the bare word, where its place says more of it.
 */
export function RankWord({ scale, word, harness, model, children = word }: Ranked & { children?: ReactNode }) {
  const { data: keyForm } = useQuery(keyFormQuery);
  const { data: models } = useQuery(modelsQuery);
  const words = scale === 'effort' ? effortScaleOf(keyForm, models, harness, model) : fenceScaleOf(keyForm, harness);
  const level = word == null ? null : levelOf(words, word);
  if (!level) return <>{children}</>;
  return (
    <span data-ranked={word}>
      <Level {...level} className="mr-1.5" />
      {children}
    </span>
  );
}
