import type { ComponentPropsWithRef } from 'react';
import { FailureBox } from './FailureBox.tsx';

/**
 * The api's refusal of an ask, beside what made it, verbatim: the package's sentence, or the api's own about the request. `not` says what
 * did not happen: `Not asked`, or `Not approved`. What else it is given is its box's: a mark, a role, a motion's style.
 */
export function Refusal({
  error,
  not = 'Not asked',
  ...rest
}: { error: { readonly message: string }; not?: string } & Omit<ComponentPropsWithRef<typeof FailureBox>, 'title' | 'said' | 'tight'>) {
  return <FailureBox data-refused {...rest} title={`${not}. The api refused it:`} said={error.message} />;
}
