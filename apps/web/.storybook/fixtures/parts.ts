/**
 * The handler of a fuller read of the api, which answers the parts of `parts` that the request's `include` names (all of them where it
 * names none), as the api's does: a story holds each part once and the board's query asks for its own.
 */
import { http, HttpResponse } from 'msw';

/**
 * Answers `GET path` with the parts of `parts` the request's `include=` names.
 * @param path The read's path, as the board asks it.
 * @param parts Each part the story holds, by name.
 */
export const partsAt = (path: string, parts: Readonly<Record<string, unknown>>) =>
  http.get(path, ({ request }) => {
    const named = new URL(request.url).searchParams.get('include')?.split(',');
    return HttpResponse.json(named === undefined ? parts : Object.fromEntries(Object.entries(parts).filter(([part]) => named.includes(part))));
  });
