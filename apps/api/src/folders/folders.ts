/**
 * The folders group's handlers (`objects`' `FoldersGroup`): the folder listing and the two writes it serves, each the
 * orchestrator's own (`foldersNamed`, `repositoryMade`, `repositoryNew`) run over the request's services (`inRequest`), the place among
 * them, its refusals answered by the one map (`answeredWrite`, objects/refused.ts). Each is `admin`'s alone, held at every access mode: a
 * session or a user the roles do not grant is refused 403, since the listing names folders of the machine beyond any step's fence.
 *
 * - `GET /api/folders?path=<typed>` — the names of the folders under what was typed, under the store's folder roots alone. 422 for a
 *   relative path, one under no root (naming `WF_FOLDER_ROOTS`), and one inside a store.
 * - `POST /api/folders/repository` — a folder under the roots made a git repository with one empty first commit. 422 as the listing,
 *   and where git will not make the commit, naming what to set.
 * - `POST /api/repositories` — a new, empty repository made in the store, at `<WF_ROOT>/repositories/<name>`. 422 for a name that is
 *   no repository's.
 */
import { foldersNamed, repositoryMade, repositoryNew } from 'agent-orchestrator';
import { Api } from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';
import { answeredWrite } from '../objects/refused.ts';

export const foldersHandlers = readsBounded(Api, 'folders', (handlers) =>
  handlers
    .handle('list', ({ query }) =>
      answeredWrite((s) => s.inRequest(foldersNamed(query.path))),
    )
    .handle('repository', ({ payload }) =>
      answeredWrite((s) => s.inRequest(repositoryMade(payload.path))),
    )
    .handle('make', ({ payload }) =>
      answeredWrite((s) => s.inRequest(repositoryNew(payload.name))),
    ),
);
