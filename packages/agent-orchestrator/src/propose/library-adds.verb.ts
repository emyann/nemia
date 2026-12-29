/**
 * The LibraryAdds of a proposal, each of a local MCP server given the server it adds (`spec.server`), so the gate shows what an approval
 * runs and the apply writes that and no other: filled from the library where the proposal gives none, and refused (`Conflict`) where it
 * gives another than the library holds now. A gate's item is judged again at each read, so it must give the server itself: one filled
 * at the approval would be one nobody was shown. An undo puts back the copy the factory held, whatever the library holds since.
 */
import { Effect } from 'effect';
import { LibraryAddSpec, serverTarget, type ProposedObject } from 'objects';
import { libraryServerHeld } from '../library/library.store.ts';
import { copyGiven, copyOf } from '../library/library.verb.ts';
import { isLocalServer } from '../factory/servers/index.ts';
import { Invalid } from '../refusal/refusal.ts';
import { tried } from '../runtime-client.ts';

/** How a proposal's adds are read: the item of a gate, judged again at its approval, or an undo of what a factory held. */
export type AddsAsked = { readonly gated: boolean; readonly undo: boolean };

/** The refusal of a gate's item that adds a local server and does not say it. */
const unsaid = (name: string, runs: string) =>
  new Invalid({
    message: `LibraryAdd ${name}: the library's server is a local one, ${runs}, and an item of a gate says what it adds: give its spec.server as nemia get mcpserver -A -o yaml prints it.`,
    details: { kind: 'Proposal', causes: [{ reason: 'FieldValueRequired', field: `spec.objects[LibraryAdd/${name}].spec.server` }] },
  });

/** One LibraryAdd with the server it adds. */
const addFilled = Effect.fnUntraced(function* (home: string, object: ProposedObject, asked: AddsAsked) {
  const { server: given, ...ref } = object.spec as LibraryAddSpec;
  if (asked.undo) return given === undefined ? object : { ...object, spec: { ...ref, server: yield* copyGiven(ref, given) } };
  const held = ref.kind === 'McpServer' ? yield* tried(() => libraryServerHeld(home, ref.name)) : undefined;
  if (asked.gated && given === undefined && held !== undefined && isLocalServer(held))
    return yield* Effect.fail(unsaid(object.metadata.name, serverTarget(held)));
  const server = yield* copyOf(home, ref, given);
  return { ...object, spec: { ...ref, ...(server !== undefined && { server }) } };
});

/**
 * The objects of a proposal, each LibraryAdd written with the local server it adds. Refused as `copyOf` refuses, and (`Invalid`) a gate's
 * item that adds a local server and does not say it.
 * @param home The store's root.
 * @param objects The objects proposed, each one its kind takes.
 * @param asked Whether the proposal is a gate's item, and whether it is an undo.
 */
export const addsFilled = Effect.fn('addsFilled')(function* (home: string, objects: readonly ProposedObject[], asked: AddsAsked) {
  return yield* Effect.forEach(objects, (object) =>
    object.kind === 'LibraryAdd' && object.spec !== undefined ? addFilled(home, object, asked) : Effect.succeed(object),
  );
});
