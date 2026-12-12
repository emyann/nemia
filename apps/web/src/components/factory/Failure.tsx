/** A refusal or a file that does not read, in the api's words: monospace, wrapped whole, in the failure hue, announced aloud. */
import type { ComponentProps } from 'react';
import { Body } from '@/components/ui/ds';
import { ink } from '@/lib/meaning';

/** The api's words, marked by the `data-*` attribute the caller gives it. */
export function Failure({ className = '', ...props }: ComponentProps<typeof Body>) {
  return (
    <Body
      component="p"
      size="small"
      role="alert"
      className={`font-mono break-words whitespace-pre-wrap ${ink.failure} ${className}`.trim()}
      {...props}
    />
  );
}
