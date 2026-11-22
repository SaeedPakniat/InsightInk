# FE-SYNC-001 — Realtime Save/Library Cross-Device Integration

- TYPE: frontend integration checkpoint after backend SYNC-001.
- STARTING HEAD: `3fe45db3b751c8799cfa9d471f412eef4bcf2990`.
- BACKEND SOURCE OF TRUTH: committed SYNC-001 backend at `3fe45db`.
- STATUS: IMPLEMENTED and VERIFIED; pending checkpoint commit/push.
- BACKEND PRODUCTION CHANGES: none.
- NEW NPM DEPENDENCIES: none.

## Goal

Complete the frontend half of cross-device Save/Library synchronization using the existing authenticated account socket.

Architecture remains:

`REST/PostgreSQL = mutation + authoritative state`

`/ws/messaging/ = live synchronization hint`

No new socket, event replay, offline mutation queue, Background Sync, CRDT, or service-worker write replay was added.

## Event contract

Frontend `MessagingRealtimeEvent` now includes exactly:

~~~ts
{
  type: 'library.save.changed'
  idea_id: number
  saved: boolean
}
~~~

No additional fields are expected.

## Existing socket reuse

FE-SYNC-001 extends the existing account-level provider:

`frontend/src/features/messaging/MessagingRealtime.tsx`

It continues using only:

`/ws/messaging/`

The provider still handles:

- `conversation.created`
- `message.created`
- `messages.read`
- `notification.created`
- `sync.required`

and now also:

- `library.save.changed`

No provider rename or broad realtime refactor was performed.

## Per-Idea cache strategy

For an incoming `library.save.changed`:

1. locate `viewerEngagementKey(event.idea_id)`;
2. if a `ViewerEngagementItem` is already cached, patch only:
   - `saved: event.saved`;
3. preserve:
   - `idea_id`;
   - `sparked`;
4. if no per-Idea cache entry exists, leave it absent.

FE-SYNC-001 deliberately does not synthesize:

~~~ts
{ idea_id, sparked: false, saved: event.saved }
~~~

because the Spark state may be unknown.

This immediate patch is required because `useViewerEngagementState(...)` is disabled and uses `staleTime: Infinity`; invalidation alone would not reliably update a visible Save button.

## Authoritative recovery

Every `library.save.changed` also invalidates:

- `SAVED_LIBRARY_QUERY_KEY`
- `VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX`

Consequences:

- an active Library query refetches authoritative `SavedLibraryItem[]`;
- active feed/detail/search/Creator/Library engagement hydrators refetch authoritative batch state;
- the websocket event never fabricates a SavedLibrary row or `saved_at`.

The existing local Save/Unsave mutations remain unchanged:

- `PUT /api/v1/ideas/{ideaId}/save/`
- `DELETE /api/v1/ideas/{ideaId}/save/`

No WebSocket write path was added.

## sync.required

Reconnect recovery continues invalidating:

- `MESSAGING_QUERY_KEY`
- `NOTIFICATIONS_QUERY_KEY`

and now also invalidates:

- `SAVED_LIBRARY_QUERY_KEY`
- `VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX`

There is no replay queue. Active REST queries recover current PostgreSQL truth.

## Same-session and idempotency behavior

The backend may broadcast the event back to the session that performed the Save/Unsave.

This is safe:

- local optimistic `saved=true` plus incoming `saved=true` remains `saved=true`;
- local optimistic `saved=false` plus incoming `saved=false` remains `saved=false`;
- Spark state is preserved;
- Library is not manually appended/removed from the event payload, so no duplicate SavedLibrary row is constructed.

## Logout/privacy

The accepted shell logout cleanup removes all non-session React Query data.

FE-SYNC-001 extends the existing logout test to seed and verify removal of:

- `SAVED_LIBRARY_QUERY_KEY`;
- `viewerEngagementKey(ideaId)`;

alongside notification private caches.

No account Save/Library state survives into the public shell or a later account session.

## Automated verification

Focused realtime/cache/logout verification:

- `MessagingRealtime.test.tsx`: 8 tests PASS.
- `RootLayout.test.tsx`: 17 tests PASS.
- focused total: 2 files / 25 tests PASS.
- TypeScript PASS.
- ESLint PASS.

Coverage includes:

- `saved=true` event;
- `saved=false` event;
- existing per-Idea cache patch;
- Spark preservation;
- different Idea unchanged;
- missing per-Idea cache remains absent;
- Library invalidation;
- viewer engagement batch invalidation;
- unrelated messaging/notification domains not invalidated by Save event;
- active Library query actually refetches;
- active engagement batch query actually refetches;
- `sync.required` still invalidates messaging + notifications and now Save/Library state;
- conversation/message/read/notification realtime regression;
- reconnect/backoff;
- 4401 session loss;
- logout/socket cleanup;
- Save/Library private-cache cleanup.

Full candidate gate before final checkpoint:

- 64 files / 276 tests PASS.
- production build PASS — 207 modules.
- CSS: 149.68 KB / 18.32 KB gzip.
- main entry: 327.17 KB / 98.16 KB gzip.
- no >500 KB Vite chunk warning.
- runtime `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --check`: PASS.

A final exact full gate is run again immediately before checkpointing.

## Real same-account browser smoke

Environment:

- live repository backend at `3fe45db`;
- live FE-SYNC frontend;
- PostgreSQL;
- temporary Redis 8 on local `:6379`;
- Chromium 157;
- Session A and Session B logged into the same disposable account;
- Session C logged into a different disposable account;
- existing published Idea `id=1`: `Control the response, not the weather`.

Normal browser registration/login and Django session cookies were used. No JWT or synthetic WebSocket token was introduced.

### Save PASS

Initial state:

- A Detail: unsaved;
- B Detail: unsaved;
- B active Library: empty;
- B active Search result: unsaved;
- unrelated C Detail: unsaved.

Session A clicked the existing Save button.

Without manual reload:

- A became Saved;
- B Detail became Saved;
- B active Library added the Idea;
- B active Search result became Saved;
- unrelated C remained unsaved;
- B Spark state remained unchanged.

### Unsave PASS

The first smoke driver attempted the second click while A's Save mutation button was still disabled during `onSettled`; that synthetic click was ignored. This was a driver timing issue, not a product failure.

The continuation waited for A's Saved button to be enabled, then clicked Unsave.

Without manual reload:

- A became unsaved;
- B Detail became unsaved;
- B active Library removed the Idea and returned to `Nothing saved yet`;
- B active Search result became unsaved;
- unrelated C remained unsaved;
- B Spark remained `false -> false`.

PostgreSQL after Unsave confirmed:

- same-account `SavedIdea` for Idea 1: absent;
- unrelated-account `SavedIdea`: absent;
- same-account Spark row: absent;
- unrelated-account Spark row: absent.

### Cross-page check

Live convergence was observed on:

- Idea Detail;
- active Saved Library;
- Search.

No page reload was used for Save/Unsave convergence.

### Compact regression

Active Library at 390×844:

- `innerWidth = 390`;
- `scrollWidth = 390`;
- direction = LTR for this English session;
- sticky application header preserved.

No horizontal overflow.

## Reconnect recovery smoke

A forced backend restart was performed while Session B pages stayed open.

Foreground Idea Detail:

- existing websocket closed;
- one new `/ws/messaging/` connection was observed;
- `sync.required` caused real GET refetches of active viewer engagement batches, including:
  - `/api/v1/me/engagement/?idea_ids=1`.

Foreground Library was tested separately because Chromium throttled the background tab's reconnect timer during the first restart.

With Library brought to foreground, a second restart produced:

- websocket reconnect attempts through the existing bounded backoff;
- one authoritative GET:
  - `/api/v1/library/saved/`.

Post-reconnect DOM state:

- B Detail: `saved=false`, `sparked=false`, Save button enabled;
- B Library: empty;
- the test Idea absent.

Recovery therefore depends on authoritative REST refetch, not missed-event replay.

## Cleanup

After smoke verification:

- both disposable users deleted;
- 3 disposable Django session records removed;
- no `fe-sync-` users remain;
- temporary Chromium profiles removed;
- temporary Redis container removed;
- temporary scripts/results removed;
- dev backend/frontend processes stopped;
- smoke ports cleared.

## Explicit exclusions

FE-SYNC-001 does not add realtime for:

- Spark;
- Follow;
- Comments;
- Creator Studio;
- moderation;
- typing;
- presence.

It also does not add:

- offline mutation queue;
- Background Sync;
- service-worker replay;
- native-app sync;
- CRDT/conflict resolution;
- new WebSocket;
- new npm dependency;
- backend production changes.

Stop after this frontend Save/Library integration checkpoint.
