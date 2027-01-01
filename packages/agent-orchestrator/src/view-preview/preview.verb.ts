/**
 * A view previewed before any run (`viewPreviewed`): what the api's `views.preview` answers, as `nemia views preview` and the MCP port ask
 * it. It reads no store and writes nothing: what it is sent may hold a person's data, and is let go with the answer.
 */
import { Effect } from 'effect';
import type { ViewPreviewAsked } from 'objects';
import { previewAnswered, previewRead } from './preview.ts';
import { sampleChecked } from './sample-check.verb.ts';

/**
 * What is refused of a schema, a view and a sample output, or the view filled as a closeout or a gate would serve it. The sample is checked
 * in a worker (`sampleChecked`), and the rest here.
 * @param asked The schema, the view or none, what it is drawn for, and the sample or none.
 */
export const viewPreviewed = Effect.fnUntraced(function* (asked: ViewPreviewAsked) {
  const read = previewRead(asked);
  return 'drawn' in read ? read : previewAnswered(read, yield* sampleChecked(read.fields));
});
