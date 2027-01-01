/**
 * A view drawn before it is saved, the pure half: which drawing stands beside its box (`previewStandOf`, proved by
 * contracts/preview-stand.contract.ts), and what a preview refuses, as lines (`refusalLinesOf`).
 */
import type { PreviewAsked, PreviewStand, PreviewStandOf } from '../../contracts/preview-stand.contract.ts';

export type { PreviewAsked, PreviewStand };

/**
 * What is drawn beside a view's box: the drawing of the text as it is now, the last good one, a wait for the first, or nothing.
 * @param asked Whether the box holds a view, where its dry run and its preview stand, and whether an earlier preview left a drawing.
 */
export const previewStandOf: PreviewStandOf = (asked) => {
  const { written, check, preview, kept } = asked;
  if (!written) return 'none';
  if (check === 'clean' && preview === 'drawn') return 'now';
  const coming = check === 'out' || (check === 'clean' && preview === 'out');
  if (!kept) return coming ? 'first' : 'none';
  return coming ? 'kept' : 'old';
};

/**
 * What a preview refuses, as lines to draw: each led by the place it is about, where its words do not name it already.
 * @param refusals What the preview refused.
 */
export const refusalLinesOf = (refusals: readonly { readonly node: string | null; readonly message: string }[]) =>
  refusals.map(({ node, message }) => ({ about: node === null || message.includes(`\`${node}\``) ? null : node, message }));
