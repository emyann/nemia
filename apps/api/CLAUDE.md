# apps/api — the workflows behind HTTP

The workflows behind HTTP, and the feed as a stream: Hono over the orchestrator's public contract (`agent-orchestrator`,
`agent-orchestrator/run`, `agent-orchestrator/workflow`; the entries:
`packages/agent-orchestrator/test/contract.test.ts`), and nothing below it: its source imports no runtime, while its
tests may import the runtime's public entries, and the test place from `agent-orchestrator/testing`. A harness fact it needs comes
from the orchestrator; what it holds today below its layer is in `docs/architecture.md`, *Who owns what*.

- **The source (`src`) is under `noUncheckedIndexedAccess`, and lint refuses a `!`** there (`.oxlintrc.json`, held by
  `packages/agent-orchestrator/test/index-reads.test.ts`): say what an absence means (the refusal or the miss the code already gives),
  never a cast or a default the contract does not give. A dictionary read stays a plain read, its `undefined` handled, with no
  `Object.hasOwn` guard put in front of it: that changes what a prototype key reads. The tests' own `test/tsconfig.json` leaves the
  flag off.
- **The one surface is browsed, and tried, from a page a person starts**: `npm run api:page [-- <url>]` serves the reference page alone
  on this machine's loopback (`bin/page.ts` over `src/openapi/browse.ts`, port 8790, `PORT` moves it), each operation named by its id
  with the endpoint's own description, and under it a *CLI and MCP* section (`EQUIVALENTS_HEADING`, `src/openapi/openapi.ts`): each
  command that links it, its help, its MCP tool and who answers for it when an agent calls it, or a line saying none does. Its request client is on, where
  the api's own page keeps it off: a request tried on the page is sent to the page (`REFERENCE_PROXY_PATH`), which forwards it to the
  address set on the page under Server — the api at `<url>` to begin with, this machine's daemon where none is given — with the token
  typed under Authentication — selected for every request, and kept by the browser for that page, so it is typed once — and no other
  header of the browser's, and says each one on a line of its terminal with its status, time
  and size. Only the page itself may ask (`sec-fetch-site`, `origin`): a request another site's page sends is refused. Browsing needs no daemon and no token; a request needs the api and a
  token of its store. `npm run api` prints the table in a terminal — command, tool, endpoint, what it takes and answers — and
  `npm run api -- <group>` one group (`src/openapi/overview.ts`); `node apps/api/src/openapi/print.ts` prints the whole document.
- **The OpenAPI document has a page to browse it beside it**: `GET /openapi` (`src/openapi/reference.ts`) is Scalar's reference, drawn
  in the browser from the document at `OPENAPI_PATH`, never a copy, so a route the document gains shows there with nothing to change.
  The page reaches no host but the api: its script is the installed `@scalar/api-reference` bundle, read by `app.ts` and served at `/openapi/scalar.js`
  (Scalar's Hono helper would load it from jsDelivr), and the viewer's fonts, telemetry, agent, MCP button, developer tools and "try
  it" client are off; a Scalar option that calls out is turned off there, and `src/openapi/reference.test.ts` refuses a page naming
  another host.
- **A body read off a response is `unknown`**: name the api's own answer type (`(await res.json()) as RunAnswer`).
- **An encoded `..` never reaches a route in a test**: `app.request` resolves `%2E%2E` before the router sees it. Send `..%2F…` to reach
  a name refusal.
- **The run object and its sub-resources answer from the app's informer** (`Informer`, one per app from `liveOf`; the
  package's `informerRead` in `rest/informer.verb.ts`): a run at rest while its record, its stamps, the feed for its tasks and its
  branch tips stand, and a moving run within the pass that judged it. The run's own read lays `wallMs` and `clock` from its row's status record, so a test reads them after a list's pass (or `passed`); before any pass the read carries neither. A write through the api drops its run (`dropInformed`, by
  `acted` in `src/objects/runs.ts`). A new input `summaryOf` reads for a run goes into one of those, or a poll answers it stale. The Run door keeps the run it
  composed for each id by its row's `stamp_revision` and hands it back to every reader while the stamp holds, so a warm read reads no record of a run that did not move. **The runs' lists
  do not use it**: `GET /api/runs`, the list asked by a field and `?watch=true` answer by queries of the `runs` table, whose rows hold the status the run controller wrote with the run (`run_namespace`, `state`, `outcome`, `finished_ms` and the `labels` table are what a query selects, orders and pages by), and decode only the page's statuses: the run controller is the one writer of the status columns. An api that ticks nothing (`--no-tick`) has no controller, so a test or an e2e world that plants runs takes the controller's pass (`runStatusesPassed`) before the list it reads: `test/passed.ts` for the api's tests, `apps/web/test/e2e/served-api.ts` for the e2e.
  `WF_VERIFY_REST=1` (set by the harness) judges every kept answer afresh and reads every record afresh (the door keeps nothing served), so every record is read
  again; a test that counts reads turns that off for its request (`unverified`). Requests overlap
  and share the feed cursor: a request keeps nothing once another has read the feed past where it read to.
- **`GET /api/stats` answers each run from its rows** (`tries`, `checks` and `run_facts`, the package's `stats/rows.store.ts`) and reads nothing else of it but the run's labels, where they live: it opens no journal and writes nothing. A run with no `run_facts` row is not counted yet. The long-lived sessions, which are of no run, are answered from `session_attempts` in the whole read and the steps view. `view=idle` is answered from `activity_spans` alone, reads no run, and refuses a filter that is one of a run's facts. The daemon's pass writes the rows as each try settles and once the run is over, and a test that plants finished runs writes them first (`statsRecorded`, the package's entry). A new figure of a run's facts is a migration of the tables; `WF_VERIFY_REST` has nothing to judge of it.
- **A run's tasks are every step's, every check's, and every earlier try's and its check's** (`runTasks` in the package's `record/record.ts`); `list(taskIds)`
  looks at no harness when nothing among them is in flight.
- **A run whose task's journal does not read is answered off its record** (`judgedOrNot` in the package's `summary/summary.verb.ts`), never judged, and not kept:
  `list` names the task in `unreadable`, and a parent's task read to see if it succeeded rejects with the `JournalError`.
- **A transcript of an attempt in flight asks its harness**: read it on a run's detail, never on the list the Factory polls.
- **Read a `Wait` by the key you mean**: a hold's `Wait` says when it needs you, which an `--after` wait never does (`holdNeedsYou`, not
  `neverSucceeds`, in the package's `summary/judged.verb.ts`).
- **A remote agent's address is shown as origin and path, never whole** (`remoteOf` in the package's `resource/told.verb.ts`): a query string can carry a key.
- **A list a page turns into a sentence carries everything the sentence is about** (`folderFiles` in the package's `resource/files.store.ts` lists what it cannot
  serve by path), and leaves out only what the run itself put there (`GIVEN`).
- **The list's `toDecide` is not the package's decision**: `decision` answers `awaiting` where `toDecide` says nothing.
- **A remote step's wait is answered with `wf say`** (`answerIn` in the package's `needsOf`), never in Claude Code.
- **A new key in `NODE_KEYS` or `AGENT_KEYS` has sites here**: see `packages/agent-orchestrator/CLAUDE.md`.
- **`objects`' `Api` is the one route table** (`docs/architecture.md`): every route the api serves is an endpoint there, served by the
  mount (`src/objects/serve.ts`, `.all(MOUNT, mount(runtime))` in `app.ts`), and Hono is the host alone — its middleware, the three
  OpenAPI routes, the MCP port and the 404. A route is added to the `Api` and handled in its group's folder (`runs/`, `steps/`, `decide/`, `server/`,
  `nemia/`, `workflows/`, `agents/`, `skills/`, `factory/`, `proposals/`, `src/objects/` for the runs and cards), never on Hono:
  `test/served.test.ts` derives what is served from the `Api`. A handler reads the request's services (`ServedNow`, the app's informer
  among them), never a layer of its own, and calls the package's verbs by type (`ENTRY.handler(input)` through `inRequest`, which gives it `StoreRoot` and `StoreConfig`),
  each request of a namespaced kind placed in its namespace's factory (`placeFor`, `answeredIn`), a write of yours taken in `default`
  alone. A refusal's status is its class's, said once (`refusedAs`, `statusOf`, `src/objects/refused.ts`).
- **The MCP port (`/mcp`, `src/mcp/`) is a protocol host, not a resource**, served by the SDK's `createMcpHandler` in both eras (2026-07-28
  and 2025-11-25), a fresh `portServer` per request, an `McpServer`: it serves Nemia's skills by the SDK's own catalog of the Skills
  extension (`skill://<name>/SKILL.md`, attached first; `loadSkills` in `app.ts` over the orchestrator's `NEMIA_SKILLS`, read once), the
  feed's templates and the files a tool hands over by `registerResource` (`nemia://{+path}` catching each URI of the scheme no feed
  template matches), and its tools by hand on its `server`: a call reads the caller's Request off `ctx.http.req`, and its tool list carries
  `PORT_LIST_TTL_MS` on 2026-07-28. It calls the `Api`'s own endpoints through the app's `fetch`
  with the caller's `Authorization`, so every middleware, refusal and memo applies as to any client (a call logs two request lines). A
  tool is a link of the command table (`served` on the entry, `toolsOf`), never added here, its words and input read once in `objects`
  for both of Nemia's seats (`toolWordsOf`, `toolDescriptionOf`), the hints alone the port's; a non-GET call always sends a JSON body, which
  the write guard asks for, and `Prefer: return=minimal` (`objects`' `RETURN_MINIMAL`). An answer fits what a host reads
  (`src/mcp/bound.ts`): a link's `query` gives the defaults a call is sent with, a list whose link gives no `limit` is asked a page of `PORT_PAGE`, a `Table`
  endpoint is asked for its Table and answered as its lines (`objects`' `tableLines`), and no answer passes `ANSWER_BOUND`: a read's
  page past it asked again shorter and any other read answered in parts (`answerFit`, `answerPartOf`): a note and a slice, each part within the bound and naming the `answerPart` of the next, which the port cuts from the answer fetched again (it keeps nothing), its digest refusing a part of an answer that changed, never cut; a file link read past the bound is served the same way by `fileRead` (`src/mcp/links.ts`), the token as `answerPart` in the URI's query, stripped before the api is called, and a file read at one commit of a repository (its answer has `content-location`) opens with a note of that commit (`commitNote`), its parts read on at it; a write is sent once and never refused for its
  answer's size, one past the bound answered as done, naming its kind, name, namespace and `resourceVersion` and the `get` that reads it
  whole (`writtenPastTheBound`); a write's dry run writes nothing and is answered in parts as a read is, and a write given an `answerPart`
  without one is refused before it is sent.
- **A write asked `Prefer: return=minimal` (RFC 7240) answers an object of a kind as a list serves it** (`src/objects/minimal.ts`, on the
  mount): each path of its kind's `LISTED_WITHOUT` left out (`objects`' `asListed`), with `Preference-Applied: return=minimal`. Without
  the header a write answers its object whole, which the board seeds its pages from. Each write that answers a kind with text declares
  its `<Kind>Listed` beside the whole as a second success of one status (`packages/objects/test/listed.test.ts`). The feed is offered as resources besides (`src/mcp/resources.ts`, `views.ts`): its templates read off the
  `Api` (`FEED_TEMPLATES`, every GET answering an `EventList`, `nemia:///api/events{?labelSelector*}` and its namespace's), declared
  `resources.subscribe` on 2026-07-28 alone. The SDK's own listen router holds each `subscriptions/listen` stream (ack, filter,
  teardown) and the port publishes through `handler.notify.resourceUpdated`; the port intercepts a listen only to refuse a URI that is
  no view (-32602 naming the templates) and to hold a reference-counted view per URI (`feedViews`), the Event list's resumable watch
  asked through the app's `fetch` with the holder's token, released when the SDK's response ends, is cancelled or its request aborts,
  and closed with its streams when the api refuses it, by an ERROR under 500 as by an answer. A read answers the view's newest `PORT_PAGE` events within `ANSWER_BOUND`, and
  an empty page at the feed's end for a URI no listen holds. A test waits for `liveViews()` to fall with `until`.
  A tool answers as an MCP task (`src/mcp/tasks.ts`) only where its link says one (`LinkTask`, `objects`), on 2026-07-28 alone, to a
  request that declares the extension: a followed task (`upgrade`) keeps nothing in the port and reads its thing again on each
  `tasks/get`, with the reader's token; a held one (`wait`) lives in the api's memory, lost at a restart, and a test waits for
  `liveTasks()` to fall with `until`. A held call is asked once with its link's `check` (`wait`'s `dryRun`) before it is held, so what the
  api refuses is the call's own error and leaves no task; a call that gives the check's key itself is answered plainly. The 2026 era asks a raw request for its `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name`
  headers (a task's id is its name), and the SDK lifts `inputResponses` off a request before its handler reads it.
  It says what Nemia is on `initialize` and `server/discover`, and which tools come first, for a host that defers its tools (`PORT_INSTRUCTIONS`,
  `src/mcp/instructions.ts`, each paragraph's port form of `objects`' `GUIDANCE`), every tool it names one the port lists. Every store, marked exposed (`WF_EXPOSED=1`) or not, loopback
  included, refuses a request with no token on every route of the api (`/api`, `/openapi`) but its three open routes (a pairing asked
  or claimed, a first-visit link claimed, each by method and path); `/mcp` takes a standing token, the person's or an agent's, never a
  session's; a page of the board needs none (`needOf`, `src/caller/caller.ts`). A file given to a tool goes inline up to
  `MAX_INLINE_BYTES` (`src/mcp/files.ts`), and a larger one by the link `upload_link` answers, then named by its File's id;
  a factory's export leaves by the link `factory_export` answers and comes in as a File `factory_import` names, never in a call's text. A
  dry run is a write's key `dryRun`, in its query or its body (`readsText`, `writes`). `requestOf` sends what `objects`' `toolRequestOf` works out of a call (the path, the query and the body), and copies the two `X-Forwarded-*` headers a link's address is read from (`reachedAt`), and no other header of the caller's but its token.
- **The board's built pages are host content, served after the mount** (`src/board/board.ts`, `GET /*`): `NEMIA_BOARD_DIR`, else the
  running code's `apps/web/dist`, `index.html` for a route of the board's, never a path under `/api`, `/openapi` or `/mcp`. The build's `.br` and `.gz` copies of a file answer a request that accepts one (`copyOf`, proved by `contracts/board-copy.contract.ts`), never under their own names; `compress` skips them for their `Content-Encoding`. The board's
  token is an HttpOnly cookie (`TOKEN_COOKIE`) the api sets and clears (`POST` and `DELETE /api/session`, `src/server/session.ts`);
  `callerGate` reads it after the bearer, on the api's own paths alone, sets it again for its whole keeping on each `GET` the
  person's cookie alone signed in (`cookieRenewed`, `src/server/renewal.ts`, proved by `contracts/cookie-renewal.contract.ts`; its
  keeping and `Secure` in `src/server/keeping.ts`) unless Forget cleared its token since (`Forgotten`, `src/server/forgotten.ts`: a
  mark kept in the app's memory for ten minutes, taken off by a sign-in, so a read answered after Forget signs nobody back in), and says on its 401 whether the store is marked exposed (`exposed`), which the
  board's token page reads; the write guard lets it pass the host but not the site,
  and a form of files only with `SCRIPTED_HEADER`, which holds while the api answers no CORS (`test/no-cors.test.ts`).
- **Who a request is from is resolved before any router** (`callerGate`, `src/caller/caller.ts`): a handler reads `caller` off `Served`,
  never the `Authorization` header, and hands it to the package's program, which judges it (`src/proposals/`). A token refused is a 401
  on every route, not the proposals' alone. Two requests are judged by no token, each sent `?link=<secret>` and no bearer: a file's upload and
  a factory's export (`needOf`, proved by `contracts/token-need.contract.ts`). The gate claims the link by its route
  (`uploadLinkClaimed`, `exportLinkClaimed`) and the caller is whoever asked for it, `presented` as `link`, which the write guard
  lets past its host, its site and its refusal of a form (`contracts/write-guard.contract.ts`). A test that presents a live token mints it through the package's `TokenDoor`, its run
  planted and its task filed on the stand-in (`src/proposals/proposals.test.ts`). No request is the person for presenting none, so the
  test seat (`test/harness.ts`) presents the person's token (`PERSON_TOKEN`) on every in-process request that presents none of its own:
  a test whose app reads a store of its own calls `seatPerson(home)`, one that means no token sends `NO_TOKEN`, and one that starts a
  real api mints a token into that api's store and sends it (`test/main.test.ts`).
- **Every list is watched by `watchable`** (`src/watch/watch.ts`, `?watch=true`): a GET whose success is a `<Kind>List` is watched by
  the mount with nothing to add (`src/objects/serve.ts`), which `src/watch/watch.test.ts` holds for every such endpoint of the `Api`. A
  watch asked for a `Table` sends one row an event (`framer`, `src/watch/frames.ts`), read off the list's own table at the same cost, the
  columns once, a removal's metadata with no cells where the record is gone; only a list that answers no `Table` refuses it, 406
  (`NotAcceptable`). A list of a kind the keyspace watches (`isWatchedKind`, `WATCHED_KINDS` in the
  orchestrator's `src/list-watch/kind-watch.ts`) is served at its revisions (`src/objects/revisioned.ts`: each object's
  `resourceVersion` the highest revision of the records it is made of, the list's the keyspace head read before its items) and its watch
  replays the keyspace from a `resourceVersion` (`kindReplay`) and follows the head on `Beats.feed`, sending no state to a resume. A watch
  asks a page past the answer bound (the cause `AnswerTooLong`) again at half (`pagesOf`, `src/watch/pages.ts`, by `objects`' `pageJudged`),
  sends its first state page by page, and reads a change of the runs by the names it says (`ListedNames`, `src/watch/named.ts`), never the list whole; one object past
  the bound by itself ends the stream with an ERROR, and the next watch of that list is refused 422 before one (`stillTooLong`). It answers 410
  where compaction removed the revision (the daemon keeps the last 5 minutes at least), 400 past the head or for no version
  (`watchStartOf`, proved by `contracts/watch-start.contract.ts`). A watch that fails once its stream has begun says why in one place, `watchStreamed`
  (`src/watch/streamed.ts`): one ERROR, last, its object the refusal's plain `Status` whatever form was asked, and none where the reader left. Where a kind's status is judged by the informer from other records
  (a card's `status.state` and `runs`, from its run), it moves without a revision until the run's observed status is a record of the
  keyspace: the runs' lists are now such a kind, each run served from its row of the `runs` table (written by the run controller where its status moved, its `metadata.resourceVersion` that row's revision, the list's the store's head), so a
  watch of them resumes from a revision like any other; the card's own run-derived `status.state` and `runs` still move without one (the
  card `store: a run's observed status is a record of the keyspace` made the Run's part). A run with no record yet (before its first pass,
  or an api served `--no-tick`) is judged on demand and may change without a revision. `WATCH_RESYNC` stays for the plain lists, which are
  read again on a feed line and on `Beats.watch`. The Event lists follow the feed (`eventsFollowed`,
  `src/feed-objects/events-watch.ts`) and resume from a byte of it (a page's `metadata.resourceVersion`, the feed's end, or the last
  event's), a byte the feed cannot be read from 410. A write of a library definition names the `resourceVersion` it was read at, and the orchestrator's writer refuses it `Conflict` where
  the definition has moved (`definitionJudged`): the api judges nothing, but a builder's schemas, written before its folder, are judged first
  (`write`, `workflows/builder.ts`). No GET writes the keyspace in any process, a `--no-tick` api included: a definition no sweep has
  numbered is served at the next revision, worked out with no write (`kindRevisions`, `definitionsNumbered`), and a writer sweeps once it
  has written. Three edges of that number: a definition read before any sweep is served at the next revision, which a hand edit before the next sweep leaves the same, so a save at that read passes and writes over the edit (the tests number the index first, `definitionsIndexed`); a restore to exactly the
  record's text returns a definition to the record's own revision (no update is lost, the files being the same), and under a daemon, in the ~2 s before a sweep, a
  reader that saw a hand edit is not sent its undo. Each object's revision is the orchestrator's (`atRevisions`); the api stamps only what no verb of its stamps — a Card,
  Proposal list, an Agent, a Skill and a Workflow, and a template's documents at the revision it stands at
  (`templateRevision`: a builtin's the Template's, one a catalog lists its Catalog's)
  (`src/objects/revisioned.ts`). A watch resumed from a revision sends DELETED for an
  object the watcher held as of it (`was`, the own record's value read by `Keyspace.before`, matched against the path's namespace and the
  label selectors: `watchFilterOf`), and for none it could not hold. Discovery (`GET /api`,
  `src/discovery/discovery.ts`) is read off the `Api` by `objects`' `resourcesOf`. The feed and a step's stream are `StreamSse`
  endpoints. The MCP port's general tools (`get`, `apply`, `delete`, `label`, `copy`, `propose`: `src/mcp/general.ts`) find a kind's
  route at call time (`kindRouteOf` over `kindRoutesOf(Api)`, the same reading discovery lists) and call it through the app's own fetch.
  `apply` is `src/mcp/apply.ts`: it reads the object served, plans by the rule the CLI shares (`objects`' `applyReadOf` and `applyPlanOf`),
  and sends the write planned as its endpoint's own tool; a kind's body is written in that rule, never here.
- **A call is judged by the package's `callJudged`**, for the wrapper of every handler (`grantJudged`, `src/objects/answer-bound.ts`), which
  records and refuses, and for `auth.canI` (`src/auth/auth.ts`), which only says it: a new rule of who may call goes there, never into
  one of the two. `reviewedCallOf` (`src/caller/reviewed.ts`) finds the endpoint asked words name; `reviewed.test.ts` walks them all.
- **No read answers past the app's bound** (`AnswerBound`, `ANSWER_MOST`): every group is built with `readsBounded`
  (`src/objects/answer-bound.ts`), never `HttpApiBuilder.group`, which gives each GET handler through `readHandled`: its success measured
  (`jsonLengthPast`) before HttpApi encodes it, inside the endpoint's effect where no middleware reaches, and past the bound a 422 naming
  the read's narrowing keys (`objects`' `READS`). `test/bounded.test.ts` reads every GET of the `Api` at a bound of 1 and names one that
  answers; `test/paged.test.ts` holds every `page` read to `LIST_PAGE`.
- **`keys` narrows a run's and a step's read** (`src/objects/keys.ts`, over `objects`' `keysPicked`): a key the answer's Schema lacks is a
  422 at `query.keys` naming the keys beside it, and so is a key this answer does not hold (`keyUnheld`), as a name of a step's `fields`
  no closeout knows is at `query.fields` (`fieldUnheld`). A step's try keeps what it asks a person (`asked`) beside any key.
  The port's `get` refuses `keys`, asking the app nothing, on a list or a kind whose read takes none (`src/mcp/general.ts`).
- **A 500 says its cause beside its request line** (`causesKept` and `causesSaid`, `src/objects/serve.ts`): the `Api`'s handler is
  built with an Effect `ErrorReporter` that keeps what each request failed or died of, and the mount logs it at Error, its stack whole,
  where the answer is a 500. Effect reports a refusal too, so a 4xx says nothing more. The handler's own logger stays off
  (`disableLogger`): `saidRequest` says the request.
- **A run of a list is served fitted to `Run`** (`fittedTo`, `src/objects/fitted.ts`): a finished run's recorded status is never written
  again, so a key `Run` gained since is missing from it. A missing key the `Run` takes null for is served null; a record that does not
  fit even so is named under `unjudged`, never a 500 of the page. A key added to `Run` that is not nullable leaves every run recorded
  before it under `unjudged`.
- **A request body is decoded by its endpoint's Schema** and refused 400 with the `field` it stopped at (`decodeRefused` in
  `src/objects/serve.ts`): no schema message reaches a response. A new key goes into the Schema in `objects`, with a test that makes it refuse.
- **A server-side `Table`** (Kubernetes' `Accept: application/json;as=Table;g=meta.k8s.io;v=v1`, `TABLE_ACCEPT`) is answered where an
  endpoint declares `Table` beside its list (runs, cards, agents, skills, factories, a factory's MCP servers) and the request accepts
  it (`wantsTable`, `src/objects/table.ts`); its columns are the orchestrator's (`runTable`, `cardTable`, `src/kind-table/`), and a row's
  object is the item's metadata (`PartialObjectMetadata`) but a card's, the card whole. One factory MCP server's `get` answers
  `PartialObjectMetadata` when the Accept asks for it (`wantsMetadata`, `METADATA_ACCEPT`), read from the record with no ask of the engine.
- **A feed fixture writes the events the runtime writes**: the runtime decodes its feed, so a fixture event missing a field the
  runtime always writes fails the read, not the assertion you meant.
- **A handler reads what it needs through `served(c, …)`** (`layer.ts`), never off a module: the engine, the store's root, the
  environment and the askers are the app's services, and a test gives its own with `appOf(Layer.merge(liveOf(), …))`
  (`test/layer.test.ts`). What a read keeps between requests is the app's too (`ReadMemo`, an asker's closure): a test wanting a fresh
  one builds an app. `StoreRoot` is the package's own service (`orchestrator/StoreRoot`), given by the app's layer from `WF_ROOT`
  with the store's settings, `StoreConfig` (`storeConfigLayer(env)` in `app.ts`, beside `Engine.live(env)`), and re-exported by `store.ts` so a route has one import site; no module of the package reads a
  root as it loads, so a test imports it at its head and hands the store it means as an environment record (`liveOf(ENV)`,
  `engine(ENV)`, `storeConfigLayer(ENV)`): only `test/harness.ts` sets the process's `WF_ROOT`, and
  `tools/guards/test/env-given.test.ts` refuses any other test file that writes a `WF_` variable as it loads.
- **A GET or a HEAD looks at each path once, its caller's check and its revision included** (`lookedOnce`, `layer.ts`): what must see a file
  as it is now within one request is a write's. The look closes with the answer, so a stream after it (a watch) reads the disk.
- **A handler's body stays a plain `async` function inside `served`**: a failure yielded in `Effect.gen` never reaches a `try` around
  it, and the routes catch what they word themselves; `runPromise` rejects with the failure itself, so `app.onError` sees its kind.
  A package's program runs over the request's engine and the app's place with `runPlaced(placeService, e, …)`, a verb of the engine itself with `engineRead` (store.ts).
- **A test is given the stand-ins, and names the real thing in a boundary file**: the runtime's test engine (`agent-runtime/testing`)
  and the test place (`agent-orchestrator/testing`), given to the app with `appOver(engine, stand)` (`Engine.over` under it) and to a
  package program with `runOver` (`test/placed.ts`); a task is filed on the stand-in and moved with `settle`, never a journal written by
  hand. A test that needs the real engine or the git place — a Claude Code file the harness reads, a journal entry the stand-in has no
  model of — is `<what>.boundary.test.ts`, and runs its programs with the `runWith` of `test/builtin-place.ts`; any other file that still
  does is on the orchestrator's `test/stand-ins.baseline.ts`, which only shrinks.
- **In a test, what a statement means goes into the test's name, an assertion's message, or a JSDoc on a property.**
- **What a route holds is taken with `acquireRelease` and let go as its scope closes** (`followFeed` under `feedEvents`): a release
  that ends a process waits for it, so a test reads its pid gone as the Effect returns. An ask requests share (`makeQuota` in
  `gauges/quota.ts`) is never interrupted by one request's going.
- **A handle count is waited for, never read once after a close** (`followers` in `src/gauges/feed.test.ts`, waited for with the `until`
  of `test/waits.ts`): a stream's reader is counted a few microtasks after its response, so a test waits for it before it breaks the feed.
- **A package program that asks the place is run with `runPlaced(placeService, e, program)`** (`src/store.ts`), the place the app's layer
  holds (`PlaceService` in `Services`, `gitPlaceLayer` in `liveOf`, `Served.placeService`); a test replaces it with
  `Layer.merge(liveOf(), PlaceService.layer(…))`, and runs a package program itself with the `runOver` of `test/placed.ts`.
- **A handler reads an agent or a skill through the package's `AgentDoor` and `SkillDoor`, run with `inRequest`** (`Served`, `layer.ts`),
  never a store of them (`loadAgents`, `agentsFor`, `skillsFor`, …; the orchestrator's `src/agents/agent-door.store.test.ts` counts the
  api's calls, none allowed): `inRequest` runs a program over the request's own services, so the door reads the app's `StoreRoot`, or
  the door a test merged into the app's layer. A test merges `agentDoorMemory()` or `skillDoorMemory()` (`agent-orchestrator/testing`)
  only where the route makes no `runPlaced` read of agents or skills, which runs outside the app's runtime and reads the files.
- **A request's factory and repository are resolved in `served`** (`placeFor`, `factory/place.ts`): a handler reads `repo` and `factory`
  off `Served`, never `?repo=` itself. A request is placed by its factory alone: one with no factory, or `default`, reads no repository
  (yours and the builtins), but a factory's named by `?repo=` — or by a folder under it, read as that repository (`holdingOf`) — and
  never the api's own, `HKB_REPO`/`repoOf` being the tick's folder alone (`main.ts`). A test reads a repository through a factory it
  files (`addFactory`, `?factory=`), never by setting `HKB_REPO`.
- **An agent fills a step by the file a start would run it with** (`stepsFilled`, the package's `roster/fills.store.ts`), never by its
  name alone: the same name in the repository and in yours are two agents. `usedBy` is the package's by-name, same-place list the delete refusal reads.
- **The app's layer holds the process's telemetry** (`telemetryLayer` in `liveOf`, `app.ts`), so every request says a line
  (`saidRequest`, `src/request/request.ts`) in a test too: a test that reads the lines merges its own `Logger.layer([keeper])` after
  `liveOf()` (`test/request.test.ts`), one that wants silence `Logger.layer([])`.
- **Every write is recorded once, at the door, by `writeAudited`** (`src/audit/audit.ts`, between `callerGate` and `writeGuard`): the verb comes from the
  endpoint's `REQUEST_ATTRIBUTES`, the status it was answered with is the outcome (a write the guard refuses is a Failure), and a failure to
  record is logged, never the request's. Reads are never recorded, nor is a preview (`?dryRun=All`, or a body's `dryRun` or `preview`, told from the endpoint's Schemas by `ENDPOINTS`); the entries are rows of the orchestrator's `audit_events` table, in a keyspace file of their own (`db/audit.db`: a record in the store's file would move every object's revision), read by
  `GET /api/auditevents` (owner only). A new write endpoint needs nothing here, but its key in `WORDS_IN` where it takes words a person gives with it (a why, a message), the one text of a body kept; a write that skips the chain is not recorded. The same list holds the edits of a factory's files made outside Nemia (`OutsideEdit`), which the orchestrator's daemon records, never `writeAudited`: tell the two by `isOutsideEdit`. `--local`
  writes of the cli never reach the api and are not recorded.
