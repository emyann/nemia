import { lazy, type ComponentType } from 'react';
import { NotLoaded } from './NotLoaded';

/**
 * A part whose code is loaded the first time it is drawn, as React's `lazy`, and which draws `NotLoaded` in its own place where that code
 * does not come, rather than throw and take the whole board down with it.
 * @param load Imports the part.
 */
export const loadedLater = <P extends object>(load: () => Promise<ComponentType<P>>) =>
  lazy(async () => {
    const part: ComponentType<P> = await load().catch((error: unknown) => {
      console.error(error);
      return NotLoaded;
    });
    return { default: part };
  });
