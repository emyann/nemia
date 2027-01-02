/**
 * How the board draws a kit button whose press is still out (`isLoading` on `Button` and `IconButton`), given to the kit by
 * `MotionRoot`: the look's wait in the icon's place, and the words a screen reader hears as it starts.
 */
import { extendLoadingButtonRecipe } from 'ui/ds/components/loading-button';
import { Pending, WORKING } from 'ui/parts';

/** The board's loading buttons. */
export const pendingRecipe = extendLoadingButtonRecipe({ icon: Pending, label: WORKING });
