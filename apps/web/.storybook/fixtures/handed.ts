/** What each text a step handed on holds (`ui/stories/handed`), by the key of the board's own read of it. */
import { TEXTS } from 'ui/stories/handed';
import { stepFileQuery } from '../../src/lib/api/steps';

export const HANDED_TEXTS = TEXTS.map(([url, source]) => [stepFileQuery(url).queryKey, source] as const);
