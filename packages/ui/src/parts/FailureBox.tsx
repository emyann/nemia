import type { ComponentPropsWithRef, ReactNode } from 'react';
import { Body } from '../ds/index.ts';

/** What the box takes besides what its `div` takes: a mark, a role, a ref, and the style a `Moving` that draws it gives. */
type FailureBoxOwn = {
  /** What failed, in our words, in the weight of a heading. */
  title?: ReactNode;
  /** Why, verbatim, in the mono face: the api's words, or a parser's. */
  said?: string;
  /** Closer, for a box inside a form's panel or a list. */
  tight?: boolean;
  /** What stands under both, in the box's own ink: a line, a way back. */
  children?: ReactNode;
};

/**
 * The failure box: the one frame a failure is said in, its edge, its ground and its ink. No other file writes that edge over that ground
 * (`apps/web/test/look.test.ts`); what a surface adds, a motion or a way out, goes around it or in it.
 */
export function FailureBox({
  title,
  said,
  tight = false,
  children,
  ...rest
}: FailureBoxOwn & Omit<ComponentPropsWithRef<'div'>, keyof FailureBoxOwn | 'className'>) {
  return (
    <div
      {...rest}
      className={`space-y-1 border border-failure bg-failure-container text-on-failure-container ${tight ? 'px-2 py-1' : 'px-3 py-2'}`}
    >
      {title !== undefined && (
        <Body size={tight ? 'small' : 'medium'} className="font-medium">
          {title}
        </Body>
      )}
      {said !== undefined && (
        <Body size="small" className="font-mono whitespace-pre-wrap break-words">
          {said}
        </Body>
      )}
      {children}
    </div>
  );
}
